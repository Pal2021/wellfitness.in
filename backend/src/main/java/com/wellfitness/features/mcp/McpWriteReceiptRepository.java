package com.wellfitness.features.mcp;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
import java.util.UUID;

interface McpWriteReceiptRepository extends JpaRepository<McpWriteReceipt, UUID> {
    Optional<McpWriteReceipt> findByUserIdAndRequestKey(UUID userId, UUID requestKey);
}
