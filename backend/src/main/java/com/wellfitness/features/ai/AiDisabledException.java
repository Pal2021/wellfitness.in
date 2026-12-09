package com.wellfitness.features.ai;

public class AiDisabledException extends RuntimeException {
    public AiDisabledException() { super("This AI feature is disabled. Smart planning and manual tracking remain available."); }
}
