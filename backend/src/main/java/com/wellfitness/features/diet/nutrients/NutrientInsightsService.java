package com.wellfitness.features.diet.nutrients;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wellfitness.features.diet.*;
import com.wellfitness.features.diet.entity.MealEntry;
import com.wellfitness.features.planning.PersonalizedPlanRepository;
import com.wellfitness.common.time.UserDates;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.*;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service @RequiredArgsConstructor @Transactional(readOnly = true)
public class NutrientInsightsService {
    private final MealEntryRepository meals;
    private final NutrientPreferencesRepository preferences;
    private final PersonalizedPlanRepository plans;
    private final ObjectMapper mapper;
    private final NutrientRecommendations recommendations;
    private final UserDates dates;
    public record Point(LocalDate date, BigDecimal amount, int knownEntries, int mealCount, boolean estimated) {}
    public record Contributor(UUID entryId, String food, String serving, LocalDate date, BigDecimal amount,
                              NutrientValue.Source source, String reference) {}
    public record Summary(Nutrient key, String name, String unit, String group, String description,
                          BigDecimal recordedTotal, BigDecimal averageRecorded, int daysWithData, int fullyCoveredLoggedDays,
                          int belowReferenceDays, int overLimitDays, int estimatedEntries, int knownEntries, int mealCount,
                          NutrientReferences.Target target, List<Point> history, List<Contributor> contributors) {}
    public record Insights(LocalDate startDate, LocalDate endDate, int loggedDays, int calendarDays,
                           NutrientPreferences preferences, String referenceVersion, String note, List<Summary> nutrients,
                           List<NutrientRecommendations.Food> recommendations, String recommendationNote) {}
    public NutrientPreferences settings(UUID user) {
        return preferences.findById(user).orElseGet(() -> {
            var p = new NutrientPreferences(); p.setUserId(user); p.setReferenceStandard("UNSPECIFIED");
            p.setReferenceSex("UNSPECIFIED"); p.setLifeStage("UNSPECIFIED"); p.setReferenceVersion(NutrientReferences.VERSION);
            plans.findByUserIdAndActiveTrue(user).ifPresent(plan -> {
                try {
                    var input = mapper.readTree(plan.getPreferencesJson());
                    if (input.path("age").isInt()) p.setAge(input.path("age").asInt());
                    p.setReferenceSex(input.path("metabolicSex").asText("UNSPECIFIED"));
                    p.setLifeStage(input.path("specialContext").asText("UNSPECIFIED"));
                } catch (Exception ignored) { /* Missing legacy profile metadata is not a normal-life-stage assertion. */ }
            });
            return p;
        });
    }
    @Transactional
    public NutrientPreferences saveSettings(UUID user, NutrientPreferences request) {
        if (request.getAge() != null && (request.getAge() < 1 || request.getAge() > 100)
                || !Set.of("MALE", "FEMALE", "UNSPECIFIED").contains(Objects.toString(request.getReferenceSex(), ""))
                || !Set.of("ICMR_IN", "NASEM_US", "UNSPECIFIED").contains(Objects.toString(request.getReferenceStandard(), ""))
                || !Set.of("NONE_REPORTED", "UNSPECIFIED", "PREGNANT_OR_BREASTFEEDING", "MEDICAL_GUIDANCE").contains(Objects.toString(request.getLifeStage(), "")))
            throw new IllegalArgumentException("Invalid reference settings");
        request.setUserId(user); // Never accept account identity from a request body.
        request.setReferenceVersion(NutrientReferences.VERSION);
        request.setOverrides(NutrientValues.normalize(request.getOverrides()));
        if (!NutrientReferences.eligible(request) && !request.getOverrides().isEmpty())
            throw new IllegalArgumentException("Automatic and manual targets require a supported adult reference and no specialist-guidance context");
        // A saved normal-life-stage choice cannot override the existing planning safety screen.
        if (requiresSpecialist(user) && NutrientReferences.eligible(request))
            throw new IllegalArgumentException("Your planning profile requires specialist guidance; nutrient tracking remains available without targets");
        NutrientReferences.targets(request);
        return preferences.save(request);
    }
    public Insights insights(UUID user, LocalDate start, LocalDate end) {
        if (start == null || end == null || start.isBefore(LocalDate.of(2000, 1, 1)) || start.isAfter(end)
                || ChronoUnit.DAYS.between(start, end) > 30 || end.isAfter(dates.today(user).plusDays(1)))
            throw new IllegalArgumentException("Use a date range of 1 to 31 days");
        var entries = meals.findByUserIdAndLoggedDateBetweenOrderByLoggedDateAscCreatedAtAsc(user, start, end);
        var p = settings(user);
        var targets = requiresSpecialist(user) ? Map.<Nutrient, NutrientReferences.Target>of() : NutrientReferences.targets(p);
        List<Summary> summaries = new ArrayList<>();
        for (Nutrient key : Nutrient.values()) {
            var target = targets.get(key);
            List<Point> points = new ArrayList<>();
            List<Contributor> contributions = new ArrayList<>();
            for (LocalDate date = start; !date.isAfter(end); date = date.plusDays(1)) {
                var day = date;
                var logged = entries.stream().filter(m -> day.equals(m.getLoggedDate())).toList();
                BigDecimal total = BigDecimal.ZERO; int known = 0; boolean estimated = false;
                for (MealEntry meal : logged) {
                    var value = meal.getNutrients() == null ? null : meal.getNutrients().get(key);
                    if (value == null || value.amount() == null) continue;
                    known++; total = total.add(value.amount());
                    estimated |= value.source() == NutrientValue.Source.AI_ESTIMATED;
                    contributions.add(new Contributor(meal.getId(), meal.getFoodName(), meal.getServing(), day,
                            value.amount(), value.source(), value.reference()));
                }
                points.add(new Point(day, known == 0 ? null : total, known, logged.size(), estimated));
            }
            var knownDays = points.stream().filter(v -> v.amount() != null).toList();
            var complete = points.stream().filter(v -> v.knownEntries() > 0 && v.knownEntries() == v.mealCount()).toList();
            BigDecimal total = knownDays.isEmpty() ? null : knownDays.stream().map(Point::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            int below = target == null || "LIMIT".equals(target.kind()) ? 0 : (int) complete.stream().filter(v -> v.amount().compareTo(target.amount()) < 0).count();
            int above = target == null ? 0 : (int) knownDays.stream().filter(v ->
                    "LIMIT".equals(target.kind()) ? v.amount().compareTo(target.amount()) >= 0
                            : target.upperLimit() != null && v.amount().compareTo(target.upperLimit()) > 0).count();
            summaries.add(new Summary(key, key.label, key.unit, key.group, key.description, total,
                    total == null ? null : total.divide(BigDecimal.valueOf(knownDays.size()), 3, RoundingMode.HALF_UP),
                    knownDays.size(), complete.size(), below, above,
                    (int) contributions.stream().filter(v -> v.source() == NutrientValue.Source.AI_ESTIMATED).count(), contributions.size(), entries.size(),
                    target, points, contributions.stream().sorted(Comparator.comparing(Contributor::amount).reversed()).limit(8).toList()));
        }
        var guidance = start.equals(end) ? recommendations.recommend(user, end, p, summaries)
                : new NutrientRecommendations.Result(List.of(), "Select today's single-day view for portion suggestions within your remaining calorie budget.");
        return new Insights(start, end, (int) entries.stream().map(MealEntry::getLoggedDate).distinct().count(),
                (int) ChronoUnit.DAYS.between(start, end) + 1, p, NutrientReferences.VERSION,
                "Recorded intake only. Averages use days with nutrient data, not missing days. Entry coverage does not prove a complete food diary. Low recorded intake is not a diagnosed deficiency. Targets are current tracking references, not historical prescriptions.", summaries, guidance.foods(), guidance.note());
    }
    private boolean requiresSpecialist(UUID user) {
        return plans.findByUserIdAndActiveTrue(user).map(plan -> {
            try { String value = mapper.readTree(plan.getPreferencesJson()).path("specialContext").asText("UNSPECIFIED");
                return "PREGNANT_OR_BREASTFEEDING".equals(value) || "MEDICAL_GUIDANCE".equals(value);
            } catch (Exception e) { return true; }
        }).orElse(false);
    }
    /** Compact context for Coach/MCP; no account identity, settings entity or unnecessary meal details. */
    public Map<String,Object> compact(UUID user, LocalDate start, LocalDate end) {
        var result = insights(user,start,end);
        var rows = result.nutrients().stream().map(row -> {
            Map<String,Object> item = new LinkedHashMap<>();
            item.put("nutrient",row.key()); item.put("unit",row.unit()); item.put("recordedTotal",row.recordedTotal());
            item.put("averageOnRecordedDays",row.averageRecorded()); item.put("daysWithData",row.daysWithData());
            item.put("knownEntries",row.knownEntries()); item.put("loggedEntries",row.mealCount()); item.put("estimatedEntries",row.estimatedEntries());
            item.put("currentDailyReference",row.target()); item.put("belowReferenceCoveredDays",row.belowReferenceDays()); item.put("overLimitRecordedDays",row.overLimitDays());
            item.put("recordedAverageBelowDailyReferenceBy",row.target()==null || row.averageRecorded()==null || "LIMIT".equals(row.target().kind()) ? null
                    : row.target().amount().subtract(row.averageRecorded()).max(BigDecimal.ZERO));
            item.put("remainingBeforeDailyLimit",row.target()==null || row.averageRecorded()==null || !"LIMIT".equals(row.target().kind()) ? null
                    : row.target().amount().subtract(row.averageRecorded()).max(BigDecimal.ZERO));
            item.put("topFoodContributors",row.contributors().stream().limit(3).toList()); return item;
        }).toList();
        return Map.of("startDate",start,"endDate",end,"loggedDays",result.loggedDays(),"calendarDays",result.calendarDays(),
                "referenceVersion",result.referenceVersion(),"nutrients",rows,"note",result.note(),
                "foodSuggestions",result.recommendations(),"suggestionNote",result.recommendationNote());
    }
    /** Respect the existing metered Coach request byte limit; request detailed provenance through diet tools. */
    public Map<String,Object> coachContext(UUID user, LocalDate start, LocalDate end, boolean includeContributors) {
        var result=insights(user,start,end);
        var rows=new LinkedHashMap<Nutrient,Object>();
        for(var row:result.nutrients()) {
            var value=new LinkedHashMap<String,Object>();
            value.put("unit",row.unit()); value.put("recordedTotal",row.recordedTotal()); value.put("recordedDayAverage",row.averageRecorded());
            value.put("daysWithData",row.daysWithData()); value.put("knownEntries",row.knownEntries()); value.put("loggedEntries",row.mealCount());
            value.put("endDayIntake",row.history().get(row.history().size()-1).amount()); value.put("estimatedEntries",row.estimatedEntries());
            value.put("dailyReference",row.target()==null ? null : Arrays.asList(row.target().amount(),row.target().kind(),row.target().manual(),row.target().upperLimit()));
            value.put("overLimitRecordedDays",row.overLimitDays());
            if(includeContributors) value.put("topFoods",row.contributors().stream().limit(2).map(food->Map.of(
                    "food",food.food().substring(0,Math.min(food.food().length(),80)),"amount",food.amount(),"source",Objects.toString(food.source(),"UNKNOWN"),"date",food.date())).toList());
            rows.put(row.key(),value);
        }
        return Map.of("nutrients",rows,"referenceVersion",result.referenceVersion(),"referenceTuple","amount, kind, manual override, food-inclusive upper limit",
                "loggedDays",result.loggedDays(),"calendarDays",result.calendarDays(),"note",result.note());
    }
}
