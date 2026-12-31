package com.wellfitness.features.mcp;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import java.math.BigDecimal;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class McpProductNutritionTest {
    @Test void scalesActualProductDataAndPreservesMissingNutrients() {
        var builder = RestClient.builder(); var server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo("https://world.openfoodfacts.org/api/v2/product/12345678.json?fields=product_name,nutriments"))
                .andRespond(withSuccess("""
                        {"status":1,"product":{"product_name":"Oats","nutriments":{"energy-kcal_100g":150,"proteins_100g":6,"fat_100g":3,"vitamin-b12_100g":0.0000024,"vitamin-b12_unit":"mcg","sodium_100g":0}}}
                        """, MediaType.APPLICATION_JSON));
        var result = new McpProductNutrition(builder.build(), new ObjectMapper()).lookup("12345678", new BigDecimal("150"));
        assertThat(result.calories()).isEqualTo(225);
        assertThat(result.protein()).isEqualByComparingTo("9");
        assertThat(result.fat()).isEqualByComparingTo("4.5");
        assertThat(result.carbs()).isNull();
        assertThat(result.nutrients().get(com.wellfitness.features.diet.nutrients.Nutrient.VITAMIN_B12).amount()).isEqualByComparingTo("3.6");
        assertThat(result.nutrients().get(com.wellfitness.features.diet.nutrients.Nutrient.SODIUM).amount()).isZero();
        assertThat(result.nutrients()).doesNotContainKey(com.wellfitness.features.diet.nutrients.Nutrient.IRON);
        assertThat(result.reference()).isEqualTo("https://world.openfoodfacts.org/product/12345678");
        server.verify();
    }
    @Test void rejectsUnknownIncompleteNegativeNonNumericAndOversizedProductData() {
        for (String json : java.util.List.of("{\"status\":0}",
                "{\"status\":1,\"product\":{\"product_name\":\"Unknown\",\"nutriments\":{}}}",
                "{\"status\":1,\"product\":{\"product_name\":\"Bad\",\"nutriments\":{\"energy-kcal_100g\":-1}}}",
                "{\"status\":1,\"product\":{\"product_name\":\"Bad\",\"nutriments\":{\"energy-kcal_100g\":\"150\"}}}",
                "x".repeat(262145))) {
            var builder = RestClient.builder(); var server = MockRestServiceServer.bindTo(builder).build();
            server.expect(requestTo("https://world.openfoodfacts.org/api/v2/product/12345678.json?fields=product_name,nutriments"))
                    .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));
            assertThatThrownBy(() -> new McpProductNutrition(builder.build(), new ObjectMapper()).lookup("12345678", new BigDecimal("100")))
                    .isInstanceOf(IllegalArgumentException.class);
            server.verify();
        }
    }
    @Test void refusesUrlsAndNonBarcodePathsBeforeNetworkAccess() {
        var builder = RestClient.builder(); var server = MockRestServiceServer.bindTo(builder).build();
        var lookup = new McpProductNutrition(builder.build(), new ObjectMapper());
        for (var barcode : java.util.List.of("https://localhost/", "1234/../12345678", "1234567", "123456789012345"))
            assertThatThrownBy(() -> lookup.lookup(barcode, BigDecimal.ONE)).isInstanceOf(IllegalArgumentException.class);
        server.verify();
    }
}
