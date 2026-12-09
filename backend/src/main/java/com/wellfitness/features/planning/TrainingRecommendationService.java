package com.wellfitness.features.planning;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.wellfitness.common.exception.BadRequestException;
import com.wellfitness.features.exercise.ExerciseRepository;
import com.wellfitness.features.exercise.entity.Exercise;
import com.wellfitness.features.split.*;
import com.wellfitness.features.split.entity.SplitTemplate;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;
import static com.wellfitness.features.planning.PlanModels.*;

@Service @RequiredArgsConstructor
public class TrainingRecommendationService {
    public static final List<String> WEEK=List.of("MON","TUE","WED","THU","FRI","SAT","SUN");
    private final SplitTemplateService templates;
    private final ExerciseRepository exercises;
    private final ObjectMapper mapper;

    @Transactional(readOnly=true)
    public Training recommend(UUID userId, Input input, Assessment assessment, List<String> warnings) {
        var all=templates.getAllTemplates().stream().sorted(Comparator.comparing(SplitTemplate::getShortName).thenComparing(t -> t.getId().toString())).toList();
        var choices=all.stream().map(t -> new TemplateChoice(t.getId(),t.getName(),t.getFrequencyDays())).toList();
        List<Exercise> known=exercises.findFiltered(userId,null,null,null).stream()
                .sorted(Comparator.comparingInt((Exercise e) -> e.getUserId()==null?0:1).thenComparing(Exercise::getName).thenComparing(e -> e.getId().toString())).toList();
        List<Exercise> catalog=known.stream()
                .filter(e -> compatible(e,input)).sorted(Comparator.comparing(Exercise::getName).thenComparing(e -> e.getId().toString())).toList();
        var available=catalog.stream().map(e -> new ExerciseChoice(e.getId(),e.getName(),e.getEquipment(),e.getMuscleGroup())).toList();
        if ("MIXED".equals(input.getWorkoutPreference())) warnings.add("Mixed sessions reserve about 10 minutes for your chosen movement. This strength catalog does not generate cardio prescriptions.");
        String preferred="MANUAL".equals(input.getMode())?"CUSTOM":input.getDaysPerWeek()<=3?"FULL_BODY":input.getDaysPerWeek()==4?"UPPER_LOWER":input.getDaysPerWeek()==5?"BRO_SPLIT":
                "ADVANCED".equals(input.getExperience())?"ARNOLD":"PPL";
        var selected=input.getTemplateId()==null?all.stream().filter(t -> preferred.equals(t.getShortName())).findFirst().orElse(all.isEmpty()?null:all.get(0)):
                all.stream().filter(t -> t.getId().equals(input.getTemplateId())).findFirst().orElseThrow(() -> new BadRequestException("Choose an existing system template"));
        var source=selected==null?List.<com.wellfitness.features.split.entity.SplitTemplateDay>of():templates.getTemplateDays(selected.getId()).stream()
                .filter(d -> !Boolean.TRUE.equals(d.getIsRestDay())).toList();
        List<Day> schedule=new ArrayList<>(); int index=0;
        for (String weekday:WEEK) {
            if (!input.getWeekdays().contains(weekday)) { schedule.add(new Day(weekday,"Rest",true,List.of())); continue; }
            var templateDay=source.isEmpty()?null:source.get(index++%source.size());
            List<ExercisePlan> planned=new ArrayList<>(); Set<UUID> used=new HashSet<>();
            if (assessment.eligible() && templateDay!=null && templateDay.getExercises()!=null) {
                try {
                    for (var raw:mapper.readTree(templateDay.getExercises())) {
                        String requested=raw.path("name").asText();
                        Exercise original=known.stream().filter(e -> e.getName().equalsIgnoreCase(requested)).findFirst().orElse(null);
                        Exercise chosen=catalog.stream().filter(e -> e.getName().equalsIgnoreCase(requested) && !used.contains(e.getId())).findFirst().orElse(null);
                        if (chosen==null && original!=null) chosen=catalog.stream()
                                .filter(e -> e.getMuscleGroup().equalsIgnoreCase(original.getMuscleGroup()) && !used.contains(e.getId())).findFirst().orElse(null);
                        if (chosen!=null && planned.size()<Math.max(2,(input.getSessionMinutes()-("MIXED".equals(input.getWorkoutPreference())?15:5))/8)) {
                            used.add(chosen.getId());
                            int reps="GET_STRONGER".equals(input.getGoal()) && Boolean.TRUE.equals(chosen.getIsCompound())?5:Math.min(30,Math.max(1,raw.path("reps").asInt(10)));
                            planned.add(new ExercisePlan(chosen.getId(),chosen.getName(),Math.min("BEGINNER".equals(input.getExperience())?3:4,Math.max(1,raw.path("sets").asInt(3))),reps));
                        }
                        if (chosen==null) warnings.add("No compatible exercise for "+requested+" in this catalog. Review the training day before activation.");
                    }
                } catch (java.io.IOException ex) { throw new BadRequestException("The selected template cannot be read; choose another template"); }
            }
            if (planned.isEmpty()) warnings.add(weekday+": no automatic exercise selection; choose compatible exercises or use your professionally reviewed plan.");
            schedule.add(new Day(weekday,templateDay==null?"Training":templateDay.getLabel(),false,planned));
        }
        return new Training(selected==null?null:selected.getId(),selected==null?"Personal plan":selected.getName(),input.getSessionMinutes(),schedule,choices,available);
    }

    private boolean compatible(Exercise exercise, Input input) {
        String equipment=exercise.getEquipment().toUpperCase(Locale.ROOT);
        if (!input.getEquipment().contains(equipment)) return false;
        if ("BODYWEIGHT".equals(input.getWorkoutPreference()) && !equipment.equals("BODYWEIGHT")) return false;
        if ("BEGINNER".equals(input.getExperience()) && !"BEGINNER".equals(exercise.getDifficulty())) return false;
        if ("INTERMEDIATE".equals(input.getExperience()) && "ADVANCED".equals(exercise.getDifficulty())) return false;
        String name=exercise.getName().toLowerCase(Locale.ROOT);
        if ((name.contains("pull-up") || name.contains("hanging")) && !input.getEquipment().contains("PULL_UP_BAR")) return false;
        if (name.contains("dip") && !input.getEquipment().contains("DIP_STATION")) return false;
        if (name.contains("ab wheel") && !input.getEquipment().contains("AB_WHEEL")) return false;
        if (name.contains("nordic")) return false;
        return !name.contains("bench") || input.getEquipment().contains("BENCH");
    }
}
