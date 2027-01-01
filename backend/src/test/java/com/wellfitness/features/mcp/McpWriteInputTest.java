package com.wellfitness.features.mcp;

import java.math.BigDecimal;
import java.util.Map;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

class McpWriteInputTest {
    private BigDecimal amount(Object value) {
        return new McpWriteInput(new McpInput(Map.of("grams", value))).decimal("grams", "0", "1000", 1);
    }

    @Test void decimalPrecisionUsesDecimalTextRatherThanBinaryModulo() {
        for (double valid : new double[]{12.6, 10.6, 1.1, 2.4, 15.6}) {
            assertThat(amount(valid)).isEqualByComparingTo(BigDecimal.valueOf(valid));
        }
        assertThat(amount(new BigDecimal("12.600"))).isEqualByComparingTo("12.6");
        assertThat(amount(0)).isZero();
        assertThat(amount(1000)).isEqualByComparingTo("1000");
    }

    @Test void rejectsExcessPrecisionOutOfRangeNonfiniteAndNonnumericInputs() {
        for (Object invalid : new Object[]{12.61, new BigDecimal("0.00001"), -0.1, 1000.1,
                Double.NaN, Double.POSITIVE_INFINITY, Double.NEGATIVE_INFINITY, "12.6", true}) {
            assertThatIllegalArgumentException().isThrownBy(() -> amount(invalid));
        }
    }

    @Test void omittedAmountsRemainOptional() {
        assertThat(new McpWriteInput(new McpInput(Map.of())).decimal("grams", "0", "1000", 1)).isNull();
    }
}
