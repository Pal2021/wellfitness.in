package com.wellfitness.features.diet.nutrients;
import com.wellfitness.common.response.ApiResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import java.util.*;
@RestController @RequestMapping("/api/diet/foods") @RequiredArgsConstructor
public class FoodCompositionController {
    private final FoodCompositionClient foods;
    @GetMapping public ApiResponse<Map<String,Object>> search(@RequestParam String query) {
        return ApiResponse.success(Map.of("available",foods.available(),"foods",foods.search(query),"basis","100 g; exact food/cooking method must be selected by user"));
    }
}
