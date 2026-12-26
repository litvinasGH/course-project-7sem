export const PASSWORD_MIN_LENGTH = 8;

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

  function validatePassword(password, { minLength = PASSWORD_MIN_LENGTH } = {}) {
    const value = String(password || '');

    if (!value) {
      return t('validation.passwordRequired');
    }

    if (value.length < minLength) {
      return t('validation.passwordMin', { min: minLength });
    }

    return '';
  }

  function validatePasswordRequired(password) {
    if (!String(password || '')) {
      return t('validation.passwordRequired');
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
    validatePasswordRequired,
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
