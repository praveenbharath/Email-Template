import { render, screen } from '@testing-library/react';
import App from './App';

test('renders the editor shell with the bundled templates loaded', () => {
  render(<App />);
  const title = screen.getByText(/Email Template Editor/i);
  expect(title).toBeInTheDocument();

  // The bundled sample data contains this template name.
  expect(screen.getByText('Monthly Newsletter')).toBeInTheDocument();
});
