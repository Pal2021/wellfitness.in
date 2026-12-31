package com.wellfitness.features.profile;

import com.wellfitness.common.exception.BadRequestException;
import com.wellfitness.common.exception.ResourceNotFoundException;
import com.wellfitness.features.auth.entity.User;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AccountDeletionService {
    private final EntityManager entities;
    private final org.springframework.beans.factory.ObjectProvider<com.wellfitness.features.mcp.OAuthGrantService> oauth;

    @Transactional
    public void delete(UUID userId, String confirmation) {
        if (!"DELETE".equals(confirmation)) throw new BadRequestException("Type DELETE to confirm account deletion");
        // Serialize with AI quota reservations and remove children before their parents.
        var user = entities.find(User.class, userId, LockModeType.PESSIMISTIC_WRITE);
        if (user == null) throw new ResourceNotFoundException("Account not found");
        oauth.ifAvailable(grants -> grants.deleteAccount(userId));
        deleteRows("delete from WorkoutSet s where s.session.id in (select w.id from WorkoutSession w where w.userId = :userId)", userId);
        deleteRows("delete from PersonalRecord r where r.userId = :userId", userId);
        deleteRows("delete from HistoricalExercisePerformance r where r.userId = :userId", userId);
        deleteRows("delete from WorkoutSession w where w.userId = :userId", userId);
        deleteRows("delete from SplitDayExercise e where e.splitDay.id in (select d.id from SplitDay d where d.split.id in (select s.id from UserSplit s where s.userId = :userId))", userId);
        deleteRows("delete from SplitDay d where d.split.id in (select s.id from UserSplit s where s.userId = :userId)", userId);
        deleteRows("delete from UserSplit s where s.userId = :userId", userId);
        for (String entity : new String[]{"McpWriteReceipt", "NutrientPreferences", "PersonalizedPlan", "MealEntry", "NutritionTarget", "BodyMeasurement", "UserStreak", "AiDailyUsage", "Exercise"}) {
            deleteRows("delete from " + entity + " e where e.userId = :userId", userId);
        }
        entities.remove(user);
        entities.flush();
        entities.clear();
    }

    private void deleteRows(String query, UUID userId) {
        entities.createQuery(query).setParameter("userId", userId).executeUpdate();
    }
}
