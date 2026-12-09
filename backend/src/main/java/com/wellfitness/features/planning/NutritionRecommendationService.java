package com.wellfitness.features.planning;

import com.wellfitness.features.diet.dto.NutritionValues;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import java.math.BigDecimal;
import static com.wellfitness.features.planning.PlanModels.*;

@Service @RequiredArgsConstructor
public class NutritionRecommendationService {
    private final PlanningRules rules;
    public NutritionValues recommend(Input input, Assessment assessment) {
        if (!assessment.eligible() || assessment.tdee()==null || "MANUAL".equals(input.getMode())) return null;
        double adjustment=switch(input.getGoal()) {
            case "LOSE_WEIGHT" -> -rules.getLossFraction();
            case "GAIN_WEIGHT", "BUILD_MUSCLE" -> rules.getGainFraction(); default -> 0;
        };
        int calories=(int)Math.round(assessment.tdee()*(1+adjustment)/10.0)*10;
        if (calories<rules.getMinimumCalories() || calories>rules.getMaximumCalories()) return null;
        double protein=Math.round(Math.min(input.getWeightKg().doubleValue()*rules.getProteinPerKg(), calories*0.30/4)*10)/10.0;
        double fat=Math.round(calories*rules.getFatFraction()/9*10)/10.0;
        double carbs=Math.round((calories-4*protein-9*fat)/4*10)/10.0;
        return new NutritionValues(calories,BigDecimal.valueOf(protein),BigDecimal.valueOf(carbs),BigDecimal.valueOf(fat));
    }
}
