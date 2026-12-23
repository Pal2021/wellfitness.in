package com.wellfitness.features.workout.history;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.GenericGenerator;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "historical_exercise_performances",
        uniqueConstraints = @UniqueConstraint(name = "uq_historical_user_source", columnNames = {"user_id", "source_key"}),
        indexes = @Index(name = "idx_historical_user_exercise", columnList = "user_id,exercise_id"))
@Getter @Setter @Builder @NoArgsConstructor @AllArgsConstructor
public class HistoricalExercisePerformance {
    @Id @GeneratedValue(generator = "UUID")
    @GenericGenerator(name = "UUID", strategy = "org.hibernate.id.UUIDGenerator")
    @Column(nullable = false, updatable = false, columnDefinition = "VARCHAR(36)")
    private UUID id;
    @Column(name = "user_id", nullable = false, columnDefinition = "VARCHAR(36)")
    private UUID userId;
    @Column(name = "exercise_id", columnDefinition = "VARCHAR(36)")
    private UUID exerciseId;
    @Column(name = "original_exercise_name", nullable = false, length = 100)
    private String originalExerciseName;
    @Column(name = "weight_kg", nullable = false, precision = 6, scale = 2)
    private BigDecimal weightKg;
    @Column(nullable = false)
    private Integer reps;
    @Column(nullable = false)
    private boolean bodyweight;
    @Enumerated(EnumType.STRING)
    @Column(name = "weight_convention", nullable = false, length = 32)
    private WeightConvention weightConvention;
    @Column(name = "performed_at")
    private LocalDateTime performedAt;
    @Column(name = "source_key", nullable = false, length = 160)
    private String sourceKey;
    @CreationTimestamp
    @Column(name = "imported_at", nullable = false, updatable = false)
    private LocalDateTime importedAt;
}
