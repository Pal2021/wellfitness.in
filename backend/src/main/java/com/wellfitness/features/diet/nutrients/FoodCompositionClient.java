package com.wellfitness.features.diet.nutrients;

import com.fasterxml.jackson.databind.*;
import org.springframework.beans.factory.annotation.*;
import org.springframework.stereotype.Component;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import java.math.*;
import java.util.*;

/** Optional free USDA lookup. No outbound request without the operator's server-only API key. */
@Component
public class FoodCompositionClient {
    public record Food(long id, String name, String source, String reference, int calories, BigDecimal proteinGrams,
                       BigDecimal carbsGrams, BigDecimal fatGrams, Map<Nutrient, NutrientValue> nutrients) {}
    private final RestClient client; private final ObjectMapper mapper; private final String key;
    @Autowired public FoodCompositionClient(ObjectMapper mapper, @Value("${USDA_FDC_API_KEY:}") String key) {
        this.mapper = mapper; this.key = key;
        var factory = new SimpleClientHttpRequestFactory(); factory.setConnectTimeout(3000); factory.setReadTimeout(5000);
        client = RestClient.builder().requestFactory(factory).build();
    }
    FoodCompositionClient(RestClient client, ObjectMapper mapper, String key) { this.client=client; this.mapper=mapper; this.key=key; }
    public boolean available() { return !key.isBlank(); }
    public List<Food> search(String query) {
        if (query == null || query.trim().length() < 2 || query.length() > 100) throw new IllegalArgumentException("Use 2-100 search characters");
        if (!available()) return List.of();
        try {
            byte[] body = client.post().uri("https://api.nal.usda.gov/fdc/v1/foods/search")
                    .header("X-Api-Key", key).body(Map.of("query", query.trim(), "dataType", List.of("Foundation", "SR Legacy", "Survey (FNDDS)"), "pageSize", 8))
                    .exchange((request,response) -> {
                        if (!response.getStatusCode().is2xxSuccessful()) throw new IllegalArgumentException("Food composition lookup unavailable");
                        byte[] bytes = response.getBody().readNBytes(524289);
                        if (bytes.length > 524288) throw new IllegalArgumentException("Food response too large"); return bytes;
                    });
            var foods = new ArrayList<Food>();
            for (JsonNode food : mapper.readTree(body).path("foods")) { var parsed = parse(food); if (parsed != null) foods.add(parsed); }
            return foods;
        } catch (Exception e) { throw new IllegalArgumentException("Food composition lookup unavailable; use saved foods, a barcode or manual entry"); }
    }
    Food parse(JsonNode food) {
        var values = new HashMap<Integer, BigDecimal>();
        for (var value : food.path("foodNutrients"))
            if (value.path("value").isNumber() && value.path("value").decimalValue().signum() >= 0)
                values.put(value.path("nutrientId").asInt(), value.path("value").decimalValue());
        if (!food.path("fdcId").canConvertToLong() || !values.containsKey(1008)) return null;
        var nutrients = new LinkedHashMap<Nutrient, NutrientValue>();
        var ids = Map.of(1114,Nutrient.VITAMIN_D,1178,Nutrient.VITAMIN_B12,1162,Nutrient.VITAMIN_C,1087,Nutrient.CALCIUM,
                1090,Nutrient.MAGNESIUM,1089,Nutrient.IRON,1095,Nutrient.ZINC,1092,Nutrient.POTASSIUM,1093,Nutrient.SODIUM,1079,Nutrient.FIBER);
        String reference = "https://fdc.nal.usda.gov/food-details/" + food.path("fdcId").asLong() + "/nutrients";
        ids.forEach((id,key) -> { if(values.containsKey(id)) nutrients.put(key,new NutrientValue(values.get(id),key.unit,NutrientValue.Source.DATABASE,reference)); });
        return new Food(food.path("fdcId").asLong(), food.path("description").asText(), "USDA FoodData Central", reference,
                values.get(1008).setScale(0,RoundingMode.HALF_UP).intValueExact(), values.get(1003), values.get(1005), values.get(1004), NutrientValues.normalize(nutrients));
    }
}
