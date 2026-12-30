import React, { useState, useRef, useEffect } from 'react';
import { applyOtpDigits } from '../utils/otpDigits';

/**
 * 6-box robust OTP component
 * Features:
 * - Backspace handles retreating naturally
 * - Pasting 6 digits fills the whole array sequentially
 * - onChange fires when fully populated
 */
export default function OTPInput({ length = 6, onChange, error, disabled = false }) {
  const [otp, setOtp] = useState(new Array(length).fill(""));
  const inputRefs = useRef([]);

  useEffect(() => {
    // Notify parent if all filled
    if (otp.every(char => char !== "")) {
      onChange(otp.join(""));
    } else {
      onChange(""); // Or leave it alone, but good practice to sync
    }
  }, [otp, onChange]);

  const handleChange = (e, index) => {
    const value = e.target.value;
    if (value && !/\d/.test(value)) return;
    const next = applyOtpDigits(otp, value, index);
    setOtp(next.digits);
    if (value) inputRefs.current[next.focus]?.focus();
  };

  const handleKeyDown = (e, index) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      const newOtp = [...otp];
      if (newOtp[index] !== "") {
        // Clear current
        newOtp[index] = "";
        setOtp(newOtp);
      } else if (index > 0) {
        // Retreat to previous and clear
        newOtp[index - 1] = "";
        setOtp(newOtp);
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < length - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasteData = e.clipboardData.getData("text").slice(0, length).replace(/[^0-9]/g, "");
    if (!pasteData) return;

    const newOtp = [...otp];
    let focusIndex = 0;

    for (let i = 0; i < length; i++) {
      if (typeof pasteData[i] !== 'undefined') {
        newOtp[i] = pasteData[i];
        focusIndex = i;
      }
    }
    setOtp(newOtp);

    if (focusIndex < length - 1) {
      inputRefs.current[focusIndex + 1]?.focus();
    } else {
      inputRefs.current[length - 1]?.focus();
    }
  };

  return (
    <div className="otp-input-group">
      {otp.map((value, index) => (
        <input
          key={index}
          ref={(ref) => (inputRefs.current[index] = ref)}
          aria-label={`Verification digit ${index + 1} of ${length}`}
          aria-invalid={!!error}
          autoComplete={index === 0 ? "one-time-code" : "off"}
          type="text"
          inputMode="numeric"
          maxLength={index === 0 ? length : 1}
          disabled={disabled}
          value={value}
          onChange={(e) => handleChange(e, index)}
          onKeyDown={(e) => handleKeyDown(e, index)}
          onPaste={handlePaste}
          className="otp-input"
        />
      ))}
    </div>
  );
}
