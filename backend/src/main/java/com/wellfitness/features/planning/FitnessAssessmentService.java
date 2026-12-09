package com.wellfitness.features.planning;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import static com.wellfitness.features.planning.PlanModels.*;

@Service @RequiredArgsConstructor
public class FitnessAssessmentService {
    private final PlanningRules rules;
    public Assessment assess(Input input) {
        double bmi=Math.round(input.getWeightKg().doubleValue()/Math.pow(input.getHeightCm()/100.0,2)*10)/10.0;
        boolean eligible=input.getAge()>=rules.getMinimumAge() && input.getAge()<=rules.getMaximumAge()
                && "NONE_REPORTED".equals(input.getSpecialContext())
                && (input.getPhysicalLimitations()==null || input.getPhysicalLimitations().isBlank())
                && bmi>=18.5 && bmi<40;
        if (!eligible) return new Assessment(input.getAge()<18?null:bmi,null,null,false,
                "Generic training and calorie recommendations are withheld. Use a plan reviewed by a qualified professional; manual tracking remains available.");
        if ("UNSPECIFIED".equals(input.getMetabolicSex())) return new Assessment(bmi,null,null,true,
                "BMI is a screening estimate, not a diagnosis. Energy estimates need the optional equation input; you can set your own targets instead.");
        int bmr=(int)Math.round(10*input.getWeightKg().doubleValue()+6.25*input.getHeightCm()-5*input.getAge()
                +("MALE".equals(input.getMetabolicSex())?5:-161));
        double factor=switch(input.getActivityLevel()) {
            case "LIGHT" -> rules.getLightFactor(); case "MODERATE" -> rules.getModerateFactor();
            case "VERY_ACTIVE" -> rules.getVeryActiveFactor(); default -> rules.getSedentaryFactor();
        };
        return new Assessment(bmi,bmr,(int)Math.round(bmr*factor),true,
                "Mifflin–St Jeor resting-energy estimate with an activity multiplier. BMI alone does not determine your goal. Actual needs vary.");
    }
}
