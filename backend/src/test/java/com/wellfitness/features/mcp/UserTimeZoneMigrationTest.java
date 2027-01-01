package com.wellfitness.features.mcp;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.FileSystemResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import java.sql.DriverManager;
import static org.assertj.core.api.Assertions.*;

class UserTimeZoneMigrationTest {
    @Test void additiveMigrationSetsOnlyTheConfirmedAccountAndPreservesLegacyData() throws Exception {
        try (var db = DriverManager.getConnection("jdbc:h2:mem:timezones;MODE=MySQL", "sa", "")) {
            var sql = db.createStatement();
            sql.execute("CREATE TABLE users(id VARCHAR(36) PRIMARY KEY, email VARCHAR(255), bodyweight_kg DECIMAL(5,2))");
            sql.execute("INSERT INTO users VALUES ('owner','PrashantPal200013@gmail.com',70.50),('other','other@example.test',80.25)");
            ScriptUtils.executeSqlScript(db, new FileSystemResource("sql/2027_01_01_user_time_zones.sql"));
            var owner = sql.executeQuery("SELECT time_zone, bodyweight_kg FROM users WHERE id='owner'");
            assertThat(owner.next()).isTrue();
            assertThat(owner.getString(1)).isEqualTo("Asia/Kolkata");
            assertThat(owner.getBigDecimal(2)).isEqualByComparingTo("70.50");
            var other = sql.executeQuery("SELECT time_zone, bodyweight_kg FROM users WHERE id='other'");
            assertThat(other.next()).isTrue();
            assertThat(other.getString(1)).isNull();
            assertThat(other.getBigDecimal(2)).isEqualByComparingTo("80.25");
        }
    }
}
