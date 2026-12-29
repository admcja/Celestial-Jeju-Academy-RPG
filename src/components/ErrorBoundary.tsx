import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Ocorreu um erro inesperado.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary capturou:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.hash = '';
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-parchment text-ink flex items-center justify-center p-6">
          <div className="nouveau-frame max-w-md w-full p-8 text-center rounded-sm">
            <h1 className="font-display text-3xl font-semibold text-ink">
              Algo interrompeu a leitura
            </h1>
            <p className="mt-3 text-sm text-sepia leading-relaxed">
              Não foi possível concluir a operação solicitada. Você pode voltar ao arquivo inicial com segurança.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-6 px-5 py-2.5 text-sm font-medium text-ivory bg-gold hover:bg-gold-dark rounded-sm transition-colors cursor-pointer"
            >
              Voltar ao início
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
