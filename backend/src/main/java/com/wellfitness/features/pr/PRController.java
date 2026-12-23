package com.wellfitness.features.pr;

import com.wellfitness.common.response.ApiResponse;
import com.wellfitness.features.auth.entity.User;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/prs")
@RequiredArgsConstructor
public class PRController {

    private final PersonalRecordQueryService personalRecordQueryService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<PersonalRecordView>>> getAllPRs(
            @AuthenticationPrincipal User user) {
        List<PersonalRecordView> prs = personalRecordQueryService.getAll(user.getId());
        return ResponseEntity.ok(ApiResponse.success(prs));
    }
}
