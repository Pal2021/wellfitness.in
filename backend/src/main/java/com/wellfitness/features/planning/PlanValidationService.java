package com.wellfitness.features.planning;

import com.wellfitness.common.exception.BadRequestException;
import com.wellfitness.features.diet.dto.NutritionTargetRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import java.util.*;
import static com.wellfitness.features.planning.PlanModels.*;

@Service @RequiredArgsConstructor
public class PlanValidationService {
    private final PlanningRules rules;
    public void preferences(Input input) {
        Set<String> allowed="HOME".equals(input.getTrainingLocation())?
                Set.of("BODYWEIGHT","DUMBBELL","BARBELL","BENCH","RESISTANCE_BAND","KETTLEBELL","PULL_UP_BAR","AB_WHEEL"):
                "OUTDOOR".equals(input.getTrainingLocation())?Set.of("BODYWEIGHT","DUMBBELL","RESISTANCE_BAND","KETTLEBELL","PULL_UP_BAR","DIP_STATION"):null;
        if (allowed!=null && !allowed.containsAll(input.getEquipment()))
            throw new BadRequestException("Select equipment available at your training location");
        if (input.getWeekdays().size()!=input.getDaysPerWeek() || new HashSet<>(input.getWeekdays()).size()!=input.getDaysPerWeek())
            throw new BadRequestException("Select exactly the requested number of distinct training weekdays");
        if (input.getTargetWeightKg()!=null) {
            int direction=input.getTargetWeightKg().compareTo(input.getWeightKg());
            if (("LOSE_WEIGHT".equals(input.getGoal()) && direction>=0)
                    || ("GAIN_WEIGHT".equals(input.getGoal()) && direction<=0))
                throw new BadRequestException("Target weight must match the direction of your selected goal");
        }
    }
    public void nutrition(NutritionTargetRequest target) {
        if (target==null) return;
        if (target.calories()!=null && target.calories()<1000) throw new BadRequestException("This planner does not support targets below 1000 kcal; seek individualized guidance");
        if (target.calories()==null || target.proteinGrams()==null || target.carbsGrams()==null || target.fatGrams()==null)
            throw new BadRequestException("Enter calories and all three macro targets, or leave nutrition targets unset");
        double energy=4*target.proteinGrams().doubleValue()+4*target.carbsGrams().doubleValue()+9*target.fatGrams().doubleValue();
        if (Math.abs(energy-target.calories())>rules.getMacroToleranceCalories())
            throw new BadRequestException("Calories must match 4 × protein + 4 × carbs + 9 × fat within " + rules.getMacroToleranceCalories() + " kcal");
    }
    public void schedule(Input input, List<Day> schedule, List<ExerciseChoice> available) {
        Set<String> days=new HashSet<>();
        Set<UUID> allowed=new HashSet<>(); available.forEach(exercise -> allowed.add(exercise.id()));
        for (Day day:schedule) {
            if (!days.add(day.dayOfWeek()) || day.restDay()==input.getWeekdays().contains(day.dayOfWeek()))
                throw new BadRequestException("Schedule must have seven distinct days matching your selected training weekdays");
            if (day.restDay() && !day.exercises().isEmpty()) throw new BadRequestException("Rest days cannot contain exercises");
            Set<UUID> unique=new HashSet<>();
            for (ExercisePlan exercise:day.exercises()) if (!allowed.contains(exercise.exerciseId()) || !unique.add(exercise.exerciseId()))
                throw new BadRequestException("Choose distinct exercises compatible with your equipment and experience");
        }
    }
}
