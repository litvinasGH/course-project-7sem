import { Component } from 'react';
import { useTranslation } from '../hooks/useTranslation';
import { logger } from '../utils/logger';

function ErrorBoundaryFallback() {
  const { t } = useTranslation();

  return (
    <section className="page">
      <div className="panel">
        <h1>{t('errors.boundaryTitle')}</h1>
        <p className="muted">{t('errors.boundaryDescription')}</p>
        <a className="button secondary" href="/projects">{t('errors.boundaryAction')}</a>
      </div>
    </section>
  );
}

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    logger.error('react_render_error', {
      error,
      componentStack: info.componentStack,
    });
  }

  render() {
    if (this.state.error) {
      return <ErrorBoundaryFallback />;
    }

    return this.props.children;
  }
}
