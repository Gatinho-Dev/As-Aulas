import { Link, useLocation, type LinkProps } from 'react-router-dom';

export default function LinkAtividade(props: LinkProps) {
  const { pathname, search } = useLocation();
  return <Link {...props} state={{ origem: pathname, filtros: search }} />;
}
