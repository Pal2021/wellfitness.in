package com.wellfitness.features.diet.nutrients;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wellfitness.features.diet.*;
import com.wellfitness.features.planning.PersonalizedPlanRepository;
import com.wellfitness.common.time.UserDates;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.*;
import java.time.LocalDate;
import java.util.*;

/** Conservative food-only proposals from actual saved servings. No invented food composition. */
@Service @RequiredArgsConstructor @Transactional(readOnly = true)
public class NutrientRecommendations {
    private final MealEntryRepository meals;
    private final NutritionTargetRepository targets;
    private final PersonalizedPlanRepository plans;
    private final ObjectMapper mapper;
    private final UserDates dates;
    public record Food(UUID entryId, String food, String serving, int calories, BigDecimal proteinGrams,
                       Map<Nutrient,NutrientValue> nutrients, String reason) {}
    public record Result(List<Food> foods, String note) {}
    public Result recommend(UUID user, LocalDate date, NutrientPreferences preferences, List<NutrientInsightsService.Summary> summaries) {
        if (!date.equals(dates.today(user)) || !preferences.isFoodSuggestionsEnabled() || !NutrientReferences.eligible(preferences))
            return new Result(List.of(),"Optional saved-food suggestions require adult references and confirmation that you have no food allergies or dietary exclusions. Suggestions are for today only.");
        String restrictions = plans.findByUserIdAndActiveTrue(user).map(plan -> {
            try {
                var input = mapper.readTree(plan.getPreferencesJson());
                if (!"NONE_REPORTED".equals(input.path("specialContext").asText("UNSPECIFIED"))) return "SPECIALIST_OR_UNKNOWN";
                return input.path("dietaryPreferences").asText("").strip().toLowerCase(Locale.ROOT);
            } catch(Exception e) { return "UNKNOWN"; }
        }).orElse("");
        if (!Set.of("", "none", "no restrictions", "omnivore").contains(restrictions))
            return new Result(List.of(),"Saved food names do not reliably disclose ingredients/allergens. Suggestions are withheld because your planning preferences include dietary restrictions; review ingredients with your coach.");
        var target = targets.findById(user).orElse(null);
        var day = meals.findByUserIdAndLoggedDateOrderByCreatedAtAsc(user,date);
        int calories = day.stream().mapToInt(m -> m.getCalories()).sum();
        if (target == null || target.getCalories() == null || target.getCalories() <= calories)
            return new Result(List.of(),"A remaining calorie budget is needed for portion suggestions.");
        BigDecimal budget = BigDecimal.valueOf(target.getCalories()-calories);
        BigDecimal proteinGap = target.getProteinGrams()!=null && day.stream().allMatch(m -> m.getProteinGrams()!=null)
                ? target.getProteinGrams().subtract(day.stream().map(m -> m.getProteinGrams()).reduce(BigDecimal.ZERO,BigDecimal::add)).max(BigDecimal.ZERO) : null;
        var savedFoods = meals.findTop20ByUserIdOrderByLoggedDateDescCreatedAtDesc(user);
        if(proteinGap!=null && proteinGap.signum()>0)
            savedFoods=savedFoods.stream().sorted(Comparator.comparing((com.wellfitness.features.diet.entity.MealEntry m) ->
                    m.getProteinGrams()==null || m.getCalories()<=0 ? BigDecimal.ZERO : m.getProteinGrams().divide(BigDecimal.valueOf(m.getCalories()),6,RoundingMode.HALF_UP)).reversed()).toList();
        var gaps = summaries.stream().filter(s -> s.target()!=null && !"LIMIT".equals(s.target().kind())
                && s.recordedTotal()!=null && s.recordedTotal().compareTo(s.target().amount())<0)
                .sorted(Comparator.comparing((NutrientInsightsService.Summary s) -> s.recordedTotal().divide(s.target().amount(),6,RoundingMode.HALF_UP))).toList();
        List<Food> result = new ArrayList<>(); Set<String> names = new HashSet<>();
        for (var gap : gaps) {
            for (var meal : savedFoods) {
                if (result.size()>=3) break;
                String name = meal.getFoodName().toLowerCase(Locale.ROOT);
                var value = meal.getNutrients()==null ? null : meal.getNutrients().get(gap.key());
                if (names.contains(name) || meal.getCalories()<=0 || meal.getProteinGrams()==null || value==null || value.amount()==null || value.amount().signum()<=0) continue;
                BigDecimal factor = BigDecimal.ONE.min(budget.divide(BigDecimal.valueOf(meal.getCalories()),6,RoundingMode.DOWN))
                        .min(gap.target().amount().subtract(gap.recordedTotal()).divide(value.amount(),6,RoundingMode.DOWN));
                if(proteinGap!=null && proteinGap.signum()>0 && meal.getProteinGrams().signum()>0)
                    factor=factor.min(proteinGap.divide(meal.getProteinGrams(),6,RoundingMode.DOWN));
                // A proposal must not knowingly exceed sodium/food-inclusive upper limits.
                for (var s : summaries) {
                    var nutrient = meal.getNutrients().get(s.key());
                    if (s.target()==null || nutrient==null || nutrient.amount()==null || nutrient.amount().signum()<=0) continue;
                    var ceiling = "LIMIT".equals(s.target().kind()) ? s.target().amount() : s.target().upperLimit();
                    if (ceiling!=null) {
                        if (s.recordedTotal()==null) { factor=BigDecimal.ZERO; break; }
                        factor=factor.min(ceiling.subtract(s.recordedTotal()).max(BigDecimal.ZERO).divide(nutrient.amount(),6,RoundingMode.DOWN));
                    }
                }
                factor=factor.setScale(2,RoundingMode.DOWN);
                if (factor.compareTo(new BigDecimal("0.25"))<0) continue;
                names.add(name);
                result.add(new Food(meal.getId(),meal.getFoodName(),factor.stripTrailingZeros().toPlainString()+" × "+Objects.toString(meal.getServing(),"saved serving"),
                        BigDecimal.valueOf(meal.getCalories()).multiply(factor).setScale(0,RoundingMode.HALF_UP).intValue(),meal.getProteinGrams().multiply(factor).setScale(1,RoundingMode.HALF_UP),
                        NutrientValues.scale(meal.getNutrients(),factor),"Adds "+gap.name().toLowerCase(Locale.ROOT)+" within the recorded calorie budget; review source accuracy and ingredients."));
                break;
            }
        }
        return new Result(result,"Alternative portions, not a combined meal plan. Missing logging can hide nutrient intake. Existing saved sources/estimates are retained; no new AI request. Confirm ingredients before eating.");
    }
}
