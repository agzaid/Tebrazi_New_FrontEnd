import { useState, useCallback } from 'react';

/**
 * useFormValidation — client-side form validation hook.
 * 
 * @param {Object} rules - Validation rules keyed by field name
 *   Each rule: { required, minLength, maxLength, pattern, patternMessage, custom }
 * @returns {{ errors, validate, validateField, clearErrors, hasErrors }}
 * 
 * Usage:
 *   const { errors, validate, validateField } = useFormValidation({
 *     email: { required: true, pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, patternMessage: 'Invalid email' },
 *     name: { required: true, minLength: 2, maxLength: 100 },
 *     phone: { pattern: /^\+?[\d\s-]{8,15}$/, patternMessage: 'Invalid phone number' },
 *   });
 * 
 *   const handleSubmit = () => {
 *     if (!validate(formData)) return;
 *     // submit...
 *   };
 */
export function useFormValidation(rules = {}) {
    const [errors, setErrors] = useState({});

    const validateField = useCallback((fieldName, value) => {
        const rule = rules[fieldName];
        if (!rule) return '';

        // Required
        if (rule.required && (!value || (typeof value === 'string' && !value.trim()))) {
            return `${fieldName} is required`;
        }

        // Skip further checks if empty and not required
        if (!value && !rule.required) return '';

        const strVal = String(value);

        // Min length
        if (rule.minLength && strVal.length < rule.minLength) {
            return `Must be at least ${rule.minLength} characters`;
        }

        // Max length
        if (rule.maxLength && strVal.length > rule.maxLength) {
            return `Must be at most ${rule.maxLength} characters`;
        }

        // Regex pattern
        if (rule.pattern && !rule.pattern.test(strVal)) {
            return rule.patternMessage || 'Invalid format';
        }

        // Custom validator
        if (rule.custom) {
            const msg = rule.custom(value);
            if (msg) return msg;
        }

        return '';
    }, [rules]);

    const validate = useCallback((data) => {
        const newErrors = {};
        let valid = true;

        for (const [field, rule] of Object.entries(rules)) {
            const error = validateField(field, data[field]);
            if (error) {
                newErrors[field] = error;
                valid = false;
            }
        }

        setErrors(newErrors);
        return valid;
    }, [rules, validateField]);

    const clearErrors = useCallback(() => setErrors({}), []);

    return {
        errors,
        validate,
        validateField: useCallback((field, value) => {
            const error = validateField(field, value);
            setErrors(prev => {
                if (error) return { ...prev, [field]: error };
                const { [field]: _, ...rest } = prev;
                return rest;
            });
            return !error;
        }, [validateField]),
        clearErrors,
        hasErrors: Object.keys(errors).length > 0,
    };
}
