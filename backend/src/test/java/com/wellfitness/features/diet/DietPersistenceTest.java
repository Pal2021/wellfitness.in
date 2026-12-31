package com.wellfitness.features.diet;

import com.wellfitness.features.diet.dto.MealEntryRequest;
import jakarta.persistence.EntityManager;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;

import java.time.LocalDate;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DataJpaTest
class DietPersistenceTest {
    @Test
    void nutrientEditsDeleteAndLegacyRequestsPreserveOwnershipAndNulls() {
        var service = new DietService(mealEntries, nutritionTargets);
        UUID owner = UUID.randomUUID(); var date = LocalDate.now();
        var values = java.util.Map.of(com.wellfitness.features.diet.nutrients.Nutrient.IRON,
                new com.wellfitness.features.diet.nutrients.NutrientValue(new BigDecimal("2.345"), "mg",
                        com.wellfitness.features.diet.nutrients.NutrientValue.Source.USER_PROVIDED, "label"));
        var saved = service.addEntry(owner, new MealEntryRequest(date, MealType.LUNCH, "Dal", "1 bowl", 200, null, null, null, null, values));
        entityManager.flush(); entityManager.clear();
        assertThat(service.getDay(owner,date).entries().get(0).nutrients()).isEqualTo(values);
        assertThatThrownBy(() -> service.updateEntry(UUID.randomUUID(),saved.id(),new MealEntryRequest(date,MealType.LUNCH,"Dal","1 bowl",200,null,null,null,null,values)))
                .isInstanceOf(com.wellfitness.common.exception.ResourceNotFoundException.class);
        assertThat(service.updateEntry(owner,saved.id(),new MealEntryRequest(date,MealType.LUNCH,"Dal","2 bowls",400,null,null,null,null)).nutrients()).isEmpty();
        service.deleteEntry(owner,saved.id()); entityManager.flush();
        assertThat(service.getDay(owner,date).entries()).isEmpty();
    }
    @Autowired MealEntryRepository mealEntries;
    @Autowired NutritionTargetRepository nutritionTargets;
    @Autowired EntityManager entityManager;

    @Test
    void manualNutritionAndRemarksPersistAcrossSaveEditAndClearWithoutAi() {
        DietService service = new DietService(mealEntries, nutritionTargets);
        UUID owner = UUID.randomUUID();
        LocalDate date = LocalDate.of(2026, 11, 8);
        var manual = new MealEntryRequest(date, MealType.LUNCH, " Dal ", " 1 bowl ", 420,
                new BigDecimal("20.1"), new BigDecimal("55.0"), new BigDecimal("12.0"), "  100g lentils, 5g oil  ");
        var saved = service.addEntry(owner, manual);
        entityManager.flush();
        entityManager.clear();

        var loaded = service.getDay(owner, date).entries().get(0);
        assertThat(loaded.remarks()).isEqualTo("100g lentils, 5g oil");
        assertThat(loaded.foodName()).isEqualTo("Dal");
        assertThat(loaded.serving()).isEqualTo("1 bowl");
        assertThat(loaded.calories()).isEqualTo(420);
        assertThat(loaded.proteinGrams()).isEqualByComparingTo("20.1");
        assertThat(loaded.carbsGrams()).isEqualByComparingTo("55.0");
        assertThat(loaded.fatGrams()).isEqualByComparingTo("12.0");

        String remarks = "x".repeat(1000);
        var edit = new MealEntryRequest(date, MealType.DINNER, "Dal and rice", "2 bowls", 700,
                new BigDecimal("30.5"), new BigDecimal("90.0"), new BigDecimal("20.0"), remarks);
        assertThat(service.updateEntry(owner, saved.id(), edit).remarks()).isEqualTo(remarks);
        entityManager.flush();
        entityManager.clear();
        loaded = service.getDay(owner, date).entries().get(0);
        assertThat(loaded.id()).isEqualTo(saved.id());
        assertThat(loaded.remarks()).isEqualTo(remarks);
        assertThat(loaded.calories()).isEqualTo(700);
        assertThat(loaded.proteinGrams()).isEqualByComparingTo("30.5");
        assertThat(loaded.carbsGrams()).isEqualByComparingTo("90.0");
        assertThat(loaded.fatGrams()).isEqualByComparingTo("20.0");
        assertThat(service.getDay(UUID.randomUUID(), date).entries()).isEmpty();

        for (String cleared : new String[]{"", null}) {
            service.updateEntry(owner, saved.id(), new MealEntryRequest(date, MealType.DINNER, "Dal", null, 0,
                    null, null, null, cleared));
            entityManager.flush();
            entityManager.clear();
            loaded = service.getDay(owner, date).entries().get(0);
            assertThat(loaded.remarks()).isEqualTo(cleared);
            assertThat(loaded.calories()).isZero();
            assertThat(loaded.proteinGrams()).isNull();
        }
    }

    @Test
    void mealDiaryPersistsAndStaysSeparatedByUserAndDate() {
        DietService service = new DietService(mealEntries, nutritionTargets);
        UUID owner = UUID.randomUUID();
        UUID anotherUser = UUID.randomUUID();
        LocalDate today = LocalDate.of(2026, 11, 8);
        var request = new MealEntryRequest(today, MealType.LUNCH, "Dal and rice", "1 bowl", 420,
                null, null, null, null);

        var saved = service.addEntry(owner, request);
        mealEntries.flush();

        assertThat(service.getDay(owner, today).entries()).hasSize(1);
        assertThat(service.getDay(owner, today).totals().calories()).isEqualTo(420);
        assertThat(service.getDay(anotherUser, today).entries()).isEmpty();
        assertThat(service.getDay(owner, today.minusDays(1)).entries()).isEmpty();

        service.deleteEntry(owner, saved.id());
        mealEntries.flush();
        assertThat(service.getDay(owner, today).entries()).isEmpty();
    }

    @Test
    void recentMealsAreLimitedSortedAndScopedToTheirOwner() {
        DietService service = new DietService(mealEntries, nutritionTargets);
        UUID owner = UUID.randomUUID();
        LocalDate date = LocalDate.of(2026, 12, 20);
        service.addEntry(owner, new MealEntryRequest(date.minusDays(1), MealType.BREAKFAST, "Oats", "1 bowl", 300,
                new BigDecimal("12"), new BigDecimal("45"), new BigDecimal("7"), null));
        service.addEntry(owner, new MealEntryRequest(date, MealType.LUNCH, "Dal", "1 bowl", 420,
                new BigDecimal("20"), new BigDecimal("55"), new BigDecimal("12"), null));
        service.addEntry(UUID.randomUUID(), new MealEntryRequest(date, MealType.DINNER, "Other user's food", null, 1,
                null, null, null, null));

        var recent = service.getRecentEntries(owner);

        assertThat(recent).extracting("foodName").containsExactly("Dal", "Oats");
        assertThat(recent.get(0).calories()).isEqualTo(420);
        assertThat(recent.get(0).proteinGrams()).isEqualByComparingTo("20");
    }
}
