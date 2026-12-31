package com.wellfitness.features.diet.nutrients;

/** Canonical consumed-serving units; a missing value is never a measured zero. */
public enum Nutrient {
    VITAMIN_D("Vitamin D", "mcg", "VITAMINS", "Supports calcium absorption and normal bone function."),
    VITAMIN_B12("Vitamin B12", "mcg", "VITAMINS", "Supports normal nerve function and red blood cell formation."),
    VITAMIN_C("Vitamin C", "mg", "VITAMINS", "Supports normal collagen formation and iron absorption."),
    CALCIUM("Calcium", "mg", "MINERALS", "Supports normal bones and muscle function."),
    MAGNESIUM("Magnesium", "mg", "MINERALS", "Supports normal muscle and nerve function."),
    IRON("Iron", "mg", "MINERALS", "Supports oxygen transport in the blood."),
    ZINC("Zinc", "mg", "MINERALS", "Supports normal immune function and tissue repair."),
    POTASSIUM("Potassium", "mg", "MINERALS", "Supports normal fluid balance and muscle function."),
    SODIUM("Sodium", "mg", "MINERALS", "An essential electrolyte; the reference is a limit, not a goal to fill."),
    FIBER("Dietary fiber", "g", "OTHER", "Supports normal bowel function. Increase food fiber gradually.");

    public final String label, unit, group, description;
    Nutrient(String label, String unit, String group, String description) {
        this.label = label; this.unit = unit; this.group = group; this.description = description;
    }
}
