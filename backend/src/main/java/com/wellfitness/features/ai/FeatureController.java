package com.wellfitness.features.ai;

import com.wellfitness.common.response.ApiResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class FeatureController {
    private final AiFeatures features;
    @GetMapping("/api/features")
    public ResponseEntity<ApiResponse<AiFeatures.Availability>> availability() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.success(features.availability()));
    }
}
