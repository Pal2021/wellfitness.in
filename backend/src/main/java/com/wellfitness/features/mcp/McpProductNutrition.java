package com.wellfitness.features.mcp;

import com.fasterxml.jackson.databind.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import java.math.*;

/** Verification means a server-side product-database match, not medical or laboratory certification. */
@Component
class McpProductNutrition {
    record Product(String name, int calories, BigDecimal protein, BigDecimal carbs, BigDecimal fat, String reference,
                   java.util.Map<com.wellfitness.features.diet.nutrients.Nutrient, com.wellfitness.features.diet.nutrients.NutrientValue> nutrients) {
        Product(String name, int calories, BigDecimal protein, BigDecimal carbs, BigDecimal fat, String reference) {
            this(name,calories,protein,carbs,fat,reference,java.util.Map.of());
        }
    }
    private final RestClient client;
    private final ObjectMapper mapper;
    @Autowired McpProductNutrition(ObjectMapper mapper) {
        var factory = new SimpleClientHttpRequestFactory() {
            @Override protected void prepareConnection(java.net.HttpURLConnection connection, String method) throws java.io.IOException {
                super.prepareConnection(connection, method);
                connection.setInstanceFollowRedirects(false);
            }
        };
        factory.setConnectTimeout(3000); factory.setReadTimeout(5000);
        this.client = RestClient.builder().requestFactory(factory).build(); this.mapper = mapper;
    }
    McpProductNutrition(RestClient client, ObjectMapper mapper) { this.client = client; this.mapper = mapper; }

    Product lookup(String barcode, BigDecimal grams) {
        if (!barcode.matches("[0-9]{8,14}")) throw new IllegalArgumentException("Use an 8-14 digit product barcode");
        try {
            // Fixed HTTPS host and numeric path only: callers cannot supply a URL/host or arbitrary network target.
            byte[] body = client.get().uri("https://world.openfoodfacts.org/api/v2/product/{code}.json?fields=product_name,nutriments", barcode)
                    .header("User-Agent", "WellFitness/1.0 (wellfitness.in)").exchange((request, response) -> {
                        if (!response.getStatusCode().is2xxSuccessful()) throw new IllegalArgumentException("Product lookup unavailable");
                        byte[] bytes = response.getBody().readNBytes(262145);
                        if (bytes.length > 262144) throw new IllegalArgumentException("Product response too large");
                        return bytes;
                    });
            var root = mapper.readTree(body);
            var product = root.path("product"); var nutrients = product.path("nutriments");
            String name = product.path("product_name").asText("").trim();
            if (root.path("status").asInt() != 1 || name.isBlank() || name.length() > 120)
                throw new IllegalArgumentException("Product not found; log user-provided or estimated nutrition instead");
            var factor = grams.divide(new BigDecimal("100"));
            var energy = amount(nutrients, "energy-kcal_100g", factor, 0);
            if (energy == null || energy.compareTo(new BigDecimal("10000")) > 0)
                throw new IllegalArgumentException("Product has no usable calorie value for this quantity");
            return new Product(name, energy.intValueExact(), amount(nutrients, "proteins_100g", factor, 1),
                    amount(nutrients, "carbohydrates_100g", factor, 1), amount(nutrients, "fat_100g", factor, 1),
                    "https://world.openfoodfacts.org/product/" + barcode,
                    com.wellfitness.features.diet.nutrients.OpenFoodFactsNutrients.extract(nutrients,grams,"https://world.openfoodfacts.org/product/"+barcode));
        } catch (IllegalArgumentException e) { throw e; }
        catch (Exception e) { throw new IllegalArgumentException("Product lookup unavailable; no meal was saved. Retry or use unverified nutrition."); }
    }
    private static BigDecimal amount(JsonNode nutrients, String key, BigDecimal factor, int scale) {
        var node = nutrients.get(key);
        if (node == null || node.isNull()) return null;
        if (!node.isNumber() || node.decimalValue().signum() < 0) throw new IllegalArgumentException("Invalid product nutrition");
        var value = node.decimalValue().multiply(factor).setScale(scale, RoundingMode.HALF_UP);
        if (value.compareTo(new BigDecimal(scale == 0 ? "10000" : "1000")) > 0)
            throw new IllegalArgumentException("Product nutrition exceeds allowed serving limits");
        return value;
    }
}
