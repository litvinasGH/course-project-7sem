export function createValidators(t) {
  function validateEmail(email) {
    const value = String(email || '').trim();

    if (!value) {
      return t('validation.emailRequired');
    }

    if (!value.includes('@')) {
      return t('validation.emailInvalid');
    }

    return '';
  }

  function validatePassword(password, { minLength = 6 } = {}) {
    const value = String(password || '');

    if (!value) {
      return t('validation.passwordRequired');
    }

    if (value.length < minLength) {
      return t('validation.passwordMin', { min: minLength });
    }

    return '';
  }

  function validateName(name) {
    const value = String(name || '').trim();

    if (!value) {
      return t('validation.nameRequired');
    }

    return '';
  }

  function validatePasswordMatch(password, repeatPassword) {
    if (!repeatPassword) {
      return t('validation.passwordConfirmRequired');
    }

    if (password !== repeatPassword) {
      return t('validation.passwordMismatch');
    }

    return '';
  }

  return {
    validateEmail,
    validatePassword,
    validateName,
    validatePasswordMatch,
  };
}

export function collectErrors(fields) {
  return Object.entries(fields).reduce((errors, [key, message]) => {
    if (message) {
      errors[key] = message;
    }

    return errors;
  }, {});
}

export function hasErrors(errors) {
  return Object.keys(errors).length > 0;
}
