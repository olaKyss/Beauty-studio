import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getClientQuickView } from './api'
import type { ClientQuickView } from '../admin-day-schedule/types'
import { ClientQuickViewModal } from '../admin-day-schedule/components/ClientQuickViewModal'

export function ClientProfilePage() {
  const navigate = useNavigate()
  const { id } = useParams()

  const clientId = Number(id)

  const [client, setClient] = useState<ClientQuickView | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!id || Number.isNaN(clientId)) {
      navigate('/clients', { replace: true })
      return
    }

    const load = async (): Promise<void> => {
      setLoading(true)
      setError(null)
      try {
        const details = await getClientQuickView(clientId)
        setClient(details)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Не вдалося завантажити картку клієнта.')
      } finally {
        setLoading(false)
      }
    }

    void load()
  }, [clientId, id, navigate])

  return (
    <ClientQuickViewModal
      client={client}
      isLoading={loading}
      error={error}
      onClose={() => navigate('/clients')}
      onEdit={Number.isNaN(clientId) ? undefined : () => navigate(`/clients/${clientId}/edit`)}
    />
  )
}

