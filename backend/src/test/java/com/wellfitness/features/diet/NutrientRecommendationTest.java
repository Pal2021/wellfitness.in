package com.wellfitness.features.diet;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wellfitness.features.diet.nutrients.*;
import com.wellfitness.features.diet.entity.*;
import com.wellfitness.features.planning.*;
import com.wellfitness.common.time.UserDates;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class NutrientRecommendationTest {
    @Test void suggestionsUseActualSavedNutritionAndRespectBudgetConsentAndRestrictions() {
        var meals=mock(MealEntryRepository.class); var targets=mock(NutritionTargetRepository.class); var plans=mock(PersonalizedPlanRepository.class);
        var dates=mock(UserDates.class);
        var service=new NutrientRecommendations(meals,targets,plans,new ObjectMapper(),dates);
        var prefs=new NutrientPreferences(); prefs.setAge(25); prefs.setReferenceSex("MALE"); prefs.setReferenceStandard("ICMR_IN"); prefs.setLifeStage("NONE_REPORTED");
        UUID user=UUID.randomUUID(); var today=LocalDate.now();
        when(dates.today(user)).thenReturn(today);
        assertThat(service.recommend(user,today,prefs,List.of()).foods()).isEmpty();
        prefs.setFoodSuggestionsEnabled(true);
        when(targets.findById(user)).thenReturn(Optional.of(NutritionTarget.builder().userId(user).calories(300).build()));
        when(meals.findByUserIdAndLoggedDateOrderByCreatedAtAsc(user,today)).thenReturn(List.of(MealEntry.builder().calories(200).build()));
        when(meals.findTop20ByUserIdOrderByLoggedDateDescCreatedAtDesc(user)).thenReturn(List.of(MealEntry.builder().id(UUID.randomUUID()).foodName("Cooked dal").serving("1 bowl").calories(200).proteinGrams(new BigDecimal("10"))
                .nutrients(Map.of(Nutrient.IRON,new NutrientValue(new BigDecimal("4"),"mg",NutrientValue.Source.DATABASE,"FDC fixture"))).build()));
        var reference=NutrientReferences.targets(prefs).get(Nutrient.IRON);
        var gap=new NutrientInsightsService.Summary(Nutrient.IRON,"Iron","mg","MINERALS","",BigDecimal.ONE,BigDecimal.ONE,1,1,1,0,0,1,1,reference,List.of(),List.of());
        var result=service.recommend(user,today,prefs,List.of(gap));
        assertThat(result.foods()).hasSize(1); assertThat(result.foods().get(0).calories()).isEqualTo(100);
        assertThat(result.foods().get(0).proteinGrams()).isEqualByComparingTo("5");
        assertThat(result.foods().get(0).nutrients().get(Nutrient.IRON).amount()).isEqualByComparingTo("2");
        when(targets.findById(user)).thenReturn(Optional.of(NutritionTarget.builder().userId(user).calories(300).proteinGrams(new BigDecimal("3")).build()));
        when(meals.findByUserIdAndLoggedDateOrderByCreatedAtAsc(user,today)).thenReturn(List.of(MealEntry.builder().calories(200).proteinGrams(BigDecimal.ZERO).build()));
        assertThat(service.recommend(user,today,prefs,List.of(gap)).foods().get(0).proteinGrams()).isEqualByComparingTo("3");
        var plan=new PersonalizedPlan(); plan.setPreferencesJson("{\"specialContext\":\"NONE_REPORTED\",\"dietaryPreferences\":\"Peanut allergy\"}");
        when(plans.findByUserIdAndActiveTrue(user)).thenReturn(Optional.of(plan));
        assertThat(service.recommend(user,today,prefs,List.of(gap)).foods()).isEmpty();
        assertThat(service.recommend(user,today.minusDays(1),prefs,List.of(gap)).foods()).isEmpty();
    }
}
