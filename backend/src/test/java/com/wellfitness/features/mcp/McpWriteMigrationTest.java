package com.wellfitness.features.mcp;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.FileSystemResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import java.sql.DriverManager;
import static org.assertj.core.api.Assertions.*;

class McpWriteMigrationTest {
    @Test void additiveMigrationPreservesLegacyMealsAndEnforcesPerAccountRetryKeys() throws Exception {
        try (var db = DriverManager.getConnection("jdbc:h2:mem:mcpwritemigration;MODE=MySQL", "sa", "")) {
            db.createStatement().execute("CREATE TABLE meal_entries(id VARCHAR(36) PRIMARY KEY, calories INT NOT NULL)");
            db.createStatement().execute("INSERT INTO meal_entries VALUES ('legacy', 250)");
            ScriptUtils.executeSqlScript(db, new FileSystemResource("sql/mcp_write_schema.sql"));
            var meal = db.createStatement().executeQuery("SELECT calories, nutrition_source, nutrition_reference FROM meal_entries WHERE id='legacy'");
            assertThat(meal.next()).isTrue(); assertThat(meal.getInt(1)).isEqualTo(250);
            assertThat(meal.getString(2)).isEqualTo("UNKNOWN"); assertThat(meal.getString(3)).isNull();
            String insert = "INSERT INTO mcp_write_receipts(id,user_id,request_key,request_hash,result_json,created_at) VALUES (?,?,?,'hash','{}',CURRENT_TIMESTAMP)";
            try (var statement = db.prepareStatement(insert)) {
                statement.setString(1, "first"); statement.setString(2, "account-a"); statement.setString(3, "intent"); statement.executeUpdate();
                statement.setString(1, "duplicate");
                assertThatThrownBy(statement::executeUpdate).isInstanceOf(java.sql.SQLException.class);
                statement.setString(1, "second"); statement.setString(2, "account-b");
                assertThat(statement.executeUpdate()).isEqualTo(1);
            }
        }
    }
}
