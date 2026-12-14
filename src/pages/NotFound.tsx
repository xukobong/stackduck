import { Link } from 'react-router-dom'
import PageShell from '../components/PageShell'
import PortfolioCta from '../components/PortfolioCta'

export default function NotFound() {
  return (
    <PageShell
      eyebrow="404 · Page not found"
      title="This page doesn’t exist"
      lede="The link may be wrong or the page may have moved. Choose where to go next."
      actions={<><PortfolioCta /><Link to="/" className="btn-ghost inline-flex items-center">Back to home</Link></>}
    />
  )
}
