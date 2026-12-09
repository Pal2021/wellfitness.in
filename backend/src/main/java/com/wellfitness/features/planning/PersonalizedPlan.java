package com.wellfitness.features.planning;

import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name="personalized_plans",indexes=@Index(name="idx_personalized_plan_user_active",columnList="user_id,active"))
@Getter @Setter @NoArgsConstructor
public class PersonalizedPlan {
    @Id @Column(columnDefinition="VARCHAR(36)") private UUID id;
    @Column(name="user_id",nullable=false,columnDefinition="VARCHAR(36)") private UUID userId;
    @Column(name="request_hash",nullable=false,length=64) private String requestHash;
    @Column(name="rules_version",nullable=false,length=64) private String rulesVersion;
    @Column(name="preferences_json",nullable=false,columnDefinition="LONGTEXT") private String preferencesJson;
    @Column(name="approved_json",nullable=false,columnDefinition="LONGTEXT") private String approvedJson;
    @Column(nullable=false) private boolean active;
    @Column(name="activated_at",nullable=false) private Instant activatedAt;
}
