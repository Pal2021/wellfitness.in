package com.wellfitness.features.profile;

import com.wellfitness.features.auth.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import com.wellfitness.common.exception.GlobalExceptionHandler;
import com.wellfitness.common.exception.BadRequestException;
import java.util.UUID;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class AccountDeletionControllerTest {
    private final AccountDeletionService service = mock(AccountDeletionService.class);
    private final User user = User.builder().id(UUID.randomUUID()).build();

    @Test void disabledFlagRejectsDeletionWithoutTouchingData() {
        var controller = new AccountDeletionController(service, false);
        assertThat(controller.availability().getBody().getData()).containsEntry("enabled", false);
        assertThat(controller.delete(user, new AccountDeletionController.Confirmation("DELETE")).getStatusCode().value()).isEqualTo(403);
        verifyNoInteractions(service);
    }

    @Test void enabledDeletesOnlyAuthenticatedUser() {
        var controller = new AccountDeletionController(service, true);
        assertThat(controller.availability().getBody().getData()).containsEntry("enabled", true);
        assertThat(controller.delete(user, new AccountDeletionController.Confirmation("DELETE")).getStatusCode().value()).isEqualTo(200);
        verify(service).delete(user.getId(), "DELETE");
    }

    @Test void malformedConfirmationReturnsBadRequest() throws Exception {
        MockMvc mvc = MockMvcBuilders.standaloneSetup(new AccountDeletionController(service, true))
                .setControllerAdvice(new GlobalExceptionHandler()).setCustomArgumentResolvers(
                        new org.springframework.web.method.support.HandlerMethodArgumentResolver() {
                            public boolean supportsParameter(org.springframework.core.MethodParameter parameter) { return parameter.getParameterType() == User.class; }
                            public Object resolveArgument(org.springframework.core.MethodParameter p, org.springframework.web.method.support.ModelAndViewContainer c, org.springframework.web.context.request.NativeWebRequest r, org.springframework.web.bind.support.WebDataBinderFactory b) { return user; }
                        }).build();
        doThrow(new BadRequestException("Type DELETE to confirm account deletion")).when(service).delete(user.getId(), "wrong");
        mvc.perform(delete("/api/profile").contentType("application/json").content("{\"confirmation\":\"wrong\"}"))
                .andExpect(status().isBadRequest());
        doThrow(new BadRequestException("Type DELETE to confirm account deletion")).when(service).delete(user.getId(), null);
        mvc.perform(delete("/api/profile").contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest());
    }
}
