package com.wellfitness.features.diet.nutrients;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.http.MediaType;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

class FoodCompositionTest {
    @Test void optionalUsdaUsesFixedHostAndPreservesAbsentValues() {
        var builder = RestClient.builder(); var server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo("https://api.nal.usda.gov/fdc/v1/foods/search")).andExpect(header("X-Api-Key", "fixture-key"))
                .andRespond(withSuccess("""
                    {"foods":[{"fdcId":123,"description":"Test cooked lentils","foodNutrients":[
                    {"nutrientId":1008,"value":120},{"nutrientId":1003,"value":8.5},
                    {"nutrientId":1089,"value":2.345},{"nutrientId":1093,"value":0}]}]}
                    """,MediaType.APPLICATION_JSON));
        var client = new FoodCompositionClient(builder.build(),new ObjectMapper(),"fixture-key");
        var food = client.search("cooked lentils").get(0);
        assertThat(food.nutrients().get(Nutrient.IRON).amount()).isEqualByComparingTo("2.345");
        assertThat(food.nutrients().get(Nutrient.SODIUM).amount()).isZero();
        assertThat(food.nutrients()).doesNotContainKey(Nutrient.VITAMIN_D);
        assertThat(food.carbsGrams()).isNull(); server.verify();
        assertThat(new FoodCompositionClient(builder.build(),new ObjectMapper(),"").search("dal")).isEmpty();
    }
}
