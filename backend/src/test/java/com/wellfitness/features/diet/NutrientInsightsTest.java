package com.wellfitness.features.diet;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wellfitness.features.diet.nutrients.*;
import com.wellfitness.common.time.UserDates;
import com.wellfitness.features.diet.entity.MealEntry;
import com.wellfitness.features.planning.PersonalizedPlanRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.mockito.Mockito.*;
import static org.assertj.core.api.Assertions.*;

class NutrientInsightsTest {
    private NutrientPreferences adult(String standard, String sex, int age) {
        var p = new NutrientPreferences(); p.setAge(age); p.setReferenceSex(sex); p.setReferenceStandard(standard); p.setLifeStage("NONE_REPORTED"); return p;
    }
    @Test void referenceSelectionLifeStageLimitsAndOverrides() {
        var p = adult("ICMR_IN", "MALE", 28);
        var targets = NutrientReferences.targets(p);
        assertThat(targets.get(Nutrient.MAGNESIUM).amount()).isEqualByComparingTo("440");
        assertThat(targets.get(Nutrient.ZINC).amount()).isEqualByComparingTo("17");
        assertThat(targets.get(Nutrient.SODIUM).kind()).isEqualTo("LIMIT");
        assertThat(targets.get(Nutrient.MAGNESIUM).upperLimit()).isNull(); // Supplemental UL must not be applied to food.
        assertThat(NutrientReferences.targets(adult("ICMR_IN", "FEMALE", 28)).get(Nutrient.IRON).amount()).isEqualByComparingTo("29");
        assertThat(NutrientReferences.targets(adult("NASEM_US", "FEMALE", 72)).get(Nutrient.CALCIUM).amount()).isEqualByComparingTo("1200");
        p.setOverrides(Map.of(Nutrient.SODIUM, new NutrientValue(new BigDecimal("2500"), "mg", null, null)));
        assertThatThrownBy(() -> NutrientReferences.targets(p)).isInstanceOf(IllegalArgumentException.class);
        p.setLifeStage("PREGNANT_OR_BREASTFEEDING"); assertThat(NutrientReferences.targets(p)).isEmpty();
        assertThat(NutrientReferences.targets(adult("ICMR_IN", "MALE", 17))).isEmpty();
        assertThat(NutrientReferences.targets(adult("UNSPECIFIED", "MALE", 30))).isEmpty();
    }
    @Test void averagesUseKnownDaysAndPreserveZeroMissingAndSources() {
        var meals = mock(MealEntryRepository.class); var prefs = mock(NutrientPreferencesRepository.class);
        var plans = mock(PersonalizedPlanRepository.class); UUID owner = UUID.randomUUID();
        var start = LocalDate.now().minusDays(6); var end = LocalDate.now();
        var m1 = MealEntry.builder().userId(owner).loggedDate(start).foodName("Dal").calories(200)
                .nutrients(Map.of(Nutrient.IRON, new NutrientValue(BigDecimal.ZERO, "mg", NutrientValue.Source.DATABASE, "FDC"))).build();
        var m2 = MealEntry.builder().userId(owner).loggedDate(end).foodName("Spinach dal").calories(300)
                .nutrients(Map.of(Nutrient.IRON, new NutrientValue(new BigDecimal("4.5"), "mg", NutrientValue.Source.AI_ESTIMATED, null))).build();
        when(meals.findByUserIdAndLoggedDateBetweenOrderByLoggedDateAscCreatedAtAsc(owner, start, end)).thenReturn(List.of(m1,m2));
        when(prefs.findById(owner)).thenReturn(Optional.of(adult("ICMR_IN", "FEMALE", 28)));
        var dates = mock(UserDates.class);
        when(dates.today(owner)).thenReturn(end);
        var service = new NutrientInsightsService(meals,prefs,plans,new ObjectMapper(),
                new NutrientRecommendations(meals,mock(NutritionTargetRepository.class),plans,new ObjectMapper(),dates),dates);
        var result = service.insights(owner,start,end);
        var iron = result.nutrients().stream().filter(v -> v.key() == Nutrient.IRON).findFirst().orElseThrow();
        assertThat(iron.recordedTotal()).isEqualByComparingTo("4.5");
        assertThat(iron.averageRecorded()).isEqualByComparingTo("2.25");
        assertThat(iron.daysWithData()).isEqualTo(2); assertThat(iron.estimatedEntries()).isEqualTo(1);
        assertThat(iron.history().get(0).amount()).isZero(); assertThat(iron.history().get(1).amount()).isNull();
        assertThat(result.nutrients().stream().filter(v -> v.key() == Nutrient.VITAMIN_D).findFirst().orElseThrow().recordedTotal()).isNull();
        assertThat(result.calendarDays()).isEqualTo(7);
        var context=service.coachContext(owner,start,end,false);
        assertThat(new ObjectMapper().findAndRegisterModules().valueToTree(context).at("/nutrients/IRON/recordedDayAverage").decimalValue()).isEqualByComparingTo("2.25");
        assertThat(new ObjectMapper().findAndRegisterModules().valueToTree(context).toString().length()).isLessThan(6000);
        assertThatThrownBy(() -> service.insights(owner,start.minusDays(31),end)).isInstanceOf(IllegalArgumentException.class);
        verify(meals,atLeastOnce()).findByUserIdAndLoggedDateBetweenOrderByLoggedDateAscCreatedAtAsc(owner,start,end);
    }
}
