import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate, useOutletContext } from 'react-router-dom'
import type { AdminOutletContext } from '../../layout/adminOutletContext'
import {
  createService,
  createServiceCategory,
  deleteService,
  deleteServiceCategory,
  getServiceCategories,
  listServices,
  updateService,
  updateServiceCategory,
  type CreateOrUpdateServicePayload,
  type ServiceListItem,
} from './api'
import './services.css'
import '../admin-day-schedule/adminDaySchedule.css'

type ModalMode = 'create' | 'edit' | null

const durationOptions = [30, 45, 60, 75, 90, 105, 120, 150, 180]

export function ServicesPage() {
  const { session } = useOutletContext<AdminOutletContext>()
  const navigate = useNavigate()

  const canManage = session.user.role === 'Owner' || session.user.staffKind === 'SalonAdmin'

  const [items, setItems] = useState<ServiceListItem[]>([])
  const [categories, setCategories] = useState<Array<{ id: number; name: string; description?: string | null }>>([])
  const [q, setQ] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [modalMode, setModalMode] = useState<ModalMode>(null)
  const [editing, setEditing] = useState<ServiceListItem | null>(null)

  const [formName, setFormName] = useState('')
  const [formCategoryId, setFormCategoryId] = useState<number | null>(null)
  const [formDurationMinutes, setFormDurationMinutes] = useState<number>(60)
  const [priceFixed, setPriceFixed] = useState<number>(0)

  const [saving, setSaving] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)

  // Category modal (so user can add category before creating a service)
  const [categoryModalOpen, setCategoryModalOpen] = useState(false)
  const [categoryModalMode, setCategoryModalMode] = useState<'create' | 'edit'>('create')
  const [editingCategoryId, setEditingCategoryId] = useState<number | null>(null)
  const editingCategoryIdRef = useRef<number | null>(null)
  editingCategoryIdRef.current = editingCategoryId
  const [categoryName, setCategoryName] = useState('')
  const [categoryDescription, setCategoryDescription] = useState('')
  const [categorySaving, setCategorySaving] = useState(false)
  const [categoryError, setCategoryError] = useState<string | null>(null)

  const loadCategories = async (): Promise<void> => {
    const list = await getServiceCategories()
    setCategories(list)
    setFormCategoryId((prev) => prev ?? list[0]?.id ?? null)
  }

  const load = async (): Promise<void> => {
    setLoading(true)
    setError(null)
    try {
      const list = await listServices(q.trim() || undefined)
      setItems(list)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не вдалося завантажити послуги.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!canManage) {
      return
    }

    void (async () => {
      await loadCategories()
      await load()
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManage])

  useEffect(() => {
    if (!canManage) return
    if (!categories.length) return
    setFormCategoryId((prev) => prev ?? categories[0]?.id ?? null)
  }, [categories, canManage])

  const openCreate = (): void => {
    setModalError(null)
    setEditing(null)
    setFormName('')
    setFormDurationMinutes(60)
    setPriceFixed(0)
    setFormCategoryId(categories[0]?.id ?? null)
    setModalMode('create')
  }

  const openEdit = (row: ServiceListItem): void => {
    setModalError(null)
    setEditing(row)
    setFormName(row.name)
    setFormCategoryId(row.serviceCategoryId)
    setFormDurationMinutes(row.durationMinutes)

    setPriceFixed(row.priceFrom)
    setModalMode('edit')
  }

  const closeModal = (): void => {
    setModalMode(null)
    setEditing(null)
    setModalError(null)
  }

  const openCategoryModal = (): void => {
    setCategoryError(null)
    setCategoryModalMode('create')
    setEditingCategoryId(null)
    setCategoryName('')
    setCategoryDescription('')
    setCategoryModalOpen(true)
  }

  const openEditCategory = (id: number): void => {
    const cat = categories.find((c) => c.id === id)
    if (!cat) {
      return
    }
    setCategoryError(null)
    setCategoryModalMode('edit')
    setEditingCategoryId(id)
    setCategoryName(cat.name)
    setCategoryDescription(cat.description ?? '')
    setCategoryModalOpen(true)
  }

  const closeCategoryModal = (): void => {
    setCategoryModalOpen(false)
    setCategoryError(null)
    setEditingCategoryId(null)
  }

  const handleDeleteCategory = async (id: number): Promise<void> => {
    const cat = categories.find((c) => c.id === id)
    if (!window.confirm(`Видалити категорію «${cat?.name ?? id}»? У ній не має бути послуг.`)) {
      return
    }

    setError(null)
    try {
      await deleteServiceCategory(id)
      const nextCategories = await getServiceCategories()
      setCategories(nextCategories)
      setFormCategoryId((prev) => (prev === id ? nextCategories[0]?.id ?? null : prev))
      await load()
      if (editingCategoryIdRef.current === id) {
        closeCategoryModal()
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не вдалося видалити категорію.')
    }
  }

  const submitCategory = async (): Promise<void> => {
    setCategoryError(null)

    const normalizedName = categoryName.trim()
    if (!normalizedName) {
      setCategoryError('Вкажіть назву категорії.')
      return
    }

    const payload = {
      name: normalizedName,
      description: categoryDescription.trim() ? categoryDescription.trim() : null,
    }

    setCategorySaving(true)
    try {
      if (categoryModalMode === 'edit' && editingCategoryId != null) {
        await updateServiceCategory(editingCategoryId, payload)
        await loadCategories()
        await load()
        closeCategoryModal()
      } else {
        const created = await createServiceCategory(payload)
        await loadCategories()
        setFormCategoryId(created.id)
        closeCategoryModal()
      }
    } catch (e) {
      setCategoryError(e instanceof Error ? e.message : 'Не вдалося зберегти категорію.')
    } finally {
      setCategorySaving(false)
    }
  }

  const submit = async (): Promise<void> => {
    setModalError(null)
    if (formCategoryId == null) {
      setModalError('Виберіть категорію.')
      return
    }

    const normalizedName = formName.trim()
    if (!normalizedName) {
      setModalError('Вкажіть назву.')
      return
    }

    const normalizedPriceFrom = priceFixed
    const normalizedPriceTo = priceFixed

    if (normalizedPriceFrom < 0 || normalizedPriceTo < 0) {
      setModalError('Ціна не може бути від’ємною.')
      return
    }

    if (formDurationMinutes <= 0) {
      setModalError('Тривалість має бути > 0.')
      return
    }

    const payload: CreateOrUpdateServicePayload = {
      name: normalizedName,
      serviceCategoryId: formCategoryId,
      durationMinutes: formDurationMinutes,
      priceFrom: normalizedPriceFrom,
      priceTo: normalizedPriceTo,
    }

    setSaving(true)
    try {
      if (modalMode === 'create') {
        await createService(payload)
        closeModal()
        await load()
        navigate(`/services`)
        return
      }

      if (modalMode === 'edit' && editing) {
        await updateService(editing.id, payload)
        closeModal()
        await load()
        return
      }
    } catch (e) {
      setModalError(e instanceof Error ? e.message : 'Не вдалося зберегти послугу.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (row: ServiceListItem): Promise<void> => {
    if (!window.confirm(`Видалити послугу "${row.name}"?`)) {
      return
    }

    setError(null)
    try {
      await deleteService(row.id)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не вдалося видалити послугу.')
    }
  }

  const groupedSections = useMemo(() => {
    const hasSearch = q.trim().length > 0
    if (hasSearch && items.length === 0) {
      return []
    }

    const byCat = new Map<number, { categoryName: string; items: ServiceListItem[] }>()
    for (const row of items) {
      let g = byCat.get(row.serviceCategoryId)
      if (!g) {
        g = { categoryName: row.categoryName, items: [] }
        byCat.set(row.serviceCategoryId, g)
      }
      g.items.push(row)
    }
    for (const g of byCat.values()) {
      g.items.sort((a, b) => a.name.localeCompare(b.name, 'uk'))
    }

    const seen = new Set<number>()
    const ordered: Array<{ id: number; title: string; items: ServiceListItem[] }> = []
    for (const c of categories) {
      const g = byCat.get(c.id)
      const sectionItems = g?.items ?? []
      if (hasSearch && sectionItems.length === 0) {
        continue
      }
      ordered.push({ id: c.id, title: c.name, items: sectionItems })
      seen.add(c.id)
    }
    const rest = [...byCat.entries()]
      .filter(([id]) => !seen.has(id))
      .map(([id, g]) => ({ id, title: g.categoryName, items: g.items }))
      .sort((a, b) => a.title.localeCompare(b.title, 'uk'))

    return hasSearch ? ordered : [...ordered, ...rest]
  }, [items, categories, q])

  if (!canManage) {
    return <Navigate to="/schedule" replace />
  }

  return (
    <section className="admin-content services-page">
      <header className="admin-content__topbar">
        <h2>Послуги</h2>
        <button type="button" className="services-page__add" onClick={openCreate}>
          + Додати послугу
        </button>
      </header>

      <div className="services-page__toolbar">
        <input
          type="search"
          className="services-page__search"
          placeholder="Пошук за назвою або категорією…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button type="button" className="services-page__find" onClick={() => void load()}>
          Знайти
        </button>
      </div>

      {error ? <div className="page-error">{error}</div> : null}
      {loading ? <div className="page-loading">Завантаження...</div> : null}

      {!loading ? (
        <div className="services-table-wrap">
          <table className="services-table">
            <thead>
              <tr>
                <th>Назва</th>
                <th>Тривалість</th>
                <th>Ціна</th>
                <th />
              </tr>
            </thead>
            {groupedSections.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={4}>
                    {categories.length === 0
                      ? 'Немає категорій. Додайте категорію через «+ Додати категорію» у формі послуги.'
                      : 'Нічого не знайдено за запитом.'}
                  </td>
                </tr>
              </tbody>
            ) : (
              groupedSections.map((section) => (
                <tbody key={section.id} className="services-table__group">
                  <tr className="services-table__category-row">
                    <td colSpan={4}>
                      <div className="services-table__category-head">
                        <span className="services-table__category-title">{section.title}</span>
                        <span className="services-table__category-actions">
                          <button type="button" className="services-table__link" onClick={() => openEditCategory(section.id)}>
                            Редагувати
                          </button>
                          <button
                            type="button"
                            className="services-table__danger services-table__danger--inline"
                            onClick={() => void handleDeleteCategory(section.id)}
                            disabled={saving || categorySaving}
                          >
                            Видалити
                          </button>
                        </span>
                      </div>
                    </td>
                  </tr>
                  {section.items.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="services-table__empty-in-category">
                        У цій категорії ще немає послуг.
                      </td>
                    </tr>
                  ) : (
                    section.items.map((row) => {
                    const isRange = row.priceFrom !== row.priceTo
                    const priceLabel = isRange ? `${row.priceFrom} - ${row.priceTo}` : `${row.priceFrom}`
                    return (
                      <tr key={row.id}>
                        <td>
                          <button type="button" className="services-table__name" onClick={() => openEdit(row)}>
                            {row.name}
                          </button>
                        </td>
                        <td>{row.durationMinutes} хв</td>
                        <td>{priceLabel} ₴</td>
                        <td>
                          <button
                            type="button"
                            className="services-table__danger"
                            onClick={() => void handleDelete(row)}
                            disabled={saving}
                          >
                            Видалити
                          </button>
                        </td>
                      </tr>
                    )
                  })
                  )}
                </tbody>
              ))
            )}
          </table>
        </div>
      ) : null}

      {modalMode ? (
        <div className="modal-backdrop" role="presentation" onClick={closeModal}>
          <div
            className="modal services-modal"
            role="dialog"
            aria-modal
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal__header">
              <h2>{modalMode === 'create' ? 'Дані про послугу' : 'Редагування послуги'}</h2>
              <button type="button" className="modal__close-btn" onClick={closeModal}>
                ×
              </button>
            </div>

            {modalError ? <div className="services-modal__error">{modalError}</div> : null}

            <div className="services-modal__content">
              <div className="modal__grid services-modal__grid-two">
                <label>
                  Назва *
                  <input value={formName} onChange={(e) => setFormName(e.target.value)} required />
                </label>

                <div className="services-modal__category-field">
                  <label>
                    Категорія *
                    <select
                      value={formCategoryId ?? ''}
                      onChange={(e) => setFormCategoryId(Number(e.target.value))}
                      required
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button type="button" className="services-modal__add-category" onClick={openCategoryModal}>
                    + Додати категорію
                  </button>
                </div>
              </div>

              <div className="services-modal__lower-grid">
                <label>
                  Ціна *
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={priceFixed}
                    onChange={(e) => setPriceFixed(Number(e.target.value))}
                    required
                  />
                </label>
                <label>
                  Тривалість *
                  <select value={formDurationMinutes} onChange={(e) => setFormDurationMinutes(Number(e.target.value))}>
                    {durationOptions.map((m) => (
                      <option key={m} value={m}>
                        {m} хв
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            <footer className="modal__footer">
              <button type="button" onClick={closeModal} className="modal__btn modal__btn--ghost" disabled={saving}>
                Скасувати
              </button>
              <button type="button" onClick={() => void submit()} disabled={saving} className="modal__btn modal__btn--primary">
                {saving ? 'Збереження…' : 'Зберегти'}
              </button>
            </footer>
          </div>
        </div>
      ) : null}

      {categoryModalOpen ? (
        <div className="modal-backdrop" role="presentation" onClick={closeCategoryModal}>
          <div className="modal services-modal" role="dialog" aria-modal onClick={(e) => e.stopPropagation()}>
            <div className="modal__header">
              <h2>{categoryModalMode === 'create' ? 'Нова категорія' : 'Редагування категорії'}</h2>
              <button type="button" className="modal__close-btn" onClick={closeCategoryModal}>
                ×
              </button>
            </div>

            {categoryError ? <div className="services-modal__error">{categoryError}</div> : null}

            <div className="services-modal__content">
              <div className="modal__grid">
                <label>
                  Назва *
                  <input value={categoryName} onChange={(e) => setCategoryName(e.target.value)} required />
                </label>
                <label>
                  Опис
                  <input value={categoryDescription} onChange={(e) => setCategoryDescription(e.target.value)} />
                </label>
              </div>
            </div>

            <footer className="modal__footer">
              <button type="button" onClick={closeCategoryModal} className="modal__btn modal__btn--ghost" disabled={categorySaving}>
                Скасувати
              </button>
              <button type="button" onClick={() => void submitCategory()} className="modal__btn modal__btn--primary" disabled={categorySaving}>
                {categorySaving ? 'Збереження…' : categoryModalMode === 'create' ? 'Створити' : 'Зберегти'}
              </button>
            </footer>
          </div>
        </div>
      ) : null}
    </section>
  )
}

