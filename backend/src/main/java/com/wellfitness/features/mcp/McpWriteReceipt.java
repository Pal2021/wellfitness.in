package com.wellfitness.features.mcp;

import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;
import java.util.UUID;

/** Committed atomically with the write. Retain until account deletion so late retries cannot duplicate data. */
@Entity @Table(name = "mcp_write_receipts", uniqueConstraints =
        @UniqueConstraint(name = "uq_mcp_write_user_request", columnNames = {"user_id", "request_key"}))
@Getter @Setter @NoArgsConstructor
class McpWriteReceipt {
    @Id @Column(columnDefinition = "VARCHAR(36)")
    private UUID id = UUID.randomUUID();
    @Column(name = "user_id", nullable = false, columnDefinition = "VARCHAR(36)")
    private UUID userId;
    @Column(name = "request_key", nullable = false, columnDefinition = "VARCHAR(36)")
    private UUID requestKey;
    @Column(name = "request_hash", nullable = false, length = 64)
    private String requestHash;
    @Column(name = "result_json", nullable = false, columnDefinition = "TEXT")
    private String resultJson;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();
}
