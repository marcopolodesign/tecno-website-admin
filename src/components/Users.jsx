import { useState, useEffect } from 'react'
import toast, { Toaster } from 'react-hot-toast'
import { 
  MagnifyingGlassIcon,
  TrashIcon,
  ArrowDownTrayIcon,
  EyeIcon,
  PlusIcon
} from '@heroicons/react/24/outline'
import { DataGrid } from '@mui/x-data-grid'
import { usersService } from '../services/usersService'
import { sellersService } from '../services/sellersService'
import membershipPlansService from '../services/membershipPlansService'
import { dataGridStyles, toastOptions } from '../lib/themeStyles'
import membershipsService from '../services/membershipsService'
import logsService from '../services/logsService'
import { getCurrentUserForLogging } from '../utils/logHelpers'
import LogsTimeline from './LogsTimeline'
import Modal from './Modal'
import SelectorContraindicaciones from './SelectorContraindicaciones'
import { useSede } from '../contexts/SedeContext'
import { supabase } from '../lib/supabase'
import cajaService from '../services/cajaService'
import { formatARS } from '../lib/dinero'
import RiesgoBadge from './RiesgoBadge'
import LineaRutinas from './LineaRutinas'

// Helper to format date without timezone issues
// Parses YYYY-MM-DD string and formats as DD/MM/YYYY without timezone shift
const formatDateSafe = (dateString) => {
  if (!dateString) return '-'
  // If it's a date string like "2025-01-25" or "2025-01-25T00:00:00"
  const datePart = dateString.split('T')[0]
  const [year, month, day] = datePart.split('-')
  if (!year || !month || !day) return '-'
  return `${day}/${month}/${year}`
}

const Users = () => {
  const { sedeId } = useSede()
  const [users, setUsers] = useState([])
  const [filteredUsers, setFilteredUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [membershipFilter, setMembershipFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [selectedUser, setSelectedUser] = useState(null)
  const [showSidePanel, setShowSidePanel] = useState(false)
  // Saldo de caja del socio (ventas fiadas por mostrador que todavía no pagó) — sólo se
  // pide cuando se abre su ficha, no en el listado entero.
  const [saldoCaja, setSaldoCaja] = useState(null)
  // Riesgo de abandono del socio abierto — siempre visible en la ficha, no sólo cuando está
  // en riesgo/alto riesgo (pedido de Mateo, 2026-09-23).
  const [riesgoSocio, setRiesgoSocio] = useState(null)
  const [editFormData, setEditFormData] = useState({})
  const [hasChanges, setHasChanges] = useState(false)
  const [sellers, setSellers] = useState([])
  const [membershipPlans, setMembershipPlans] = useState([])
  const [arquetipos, setArquetipos] = useState([])
  const [showReasonModal, setShowReasonModal] = useState(false)
  const [reasonData, setReasonData] = useState({
    userId: null,
    newStatus: '',
    reason: ''
  })
  const [showCreateModal, setShowCreateModal] = useState(false)
  // Calculate default end date (1 month from today)
  const getDefaultEndDate = () => {
    const today = new Date()
    const endDate = new Date(today)
    endDate.setMonth(endDate.getMonth() + 1)
    return endDate.toISOString().split('T')[0]
  }

  const [createFormData, setCreateFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    trainingGoal: '',
    membershipType: 'mensual',
    startDate: new Date().toISOString().split('T')[0],
    endDate: getDefaultEndDate(),
    emergencyContact: '',
    emergencyPhone: '',
    medicalNotes: '',
    notes: '',
    createPayment: true,
    paymentMethod: 'efectivo',
    paymentAmount: 60000,
    paymentNotes: ''
  })
  const [showRenewalModal, setShowRenewalModal] = useState(false)
  const [renewalFormData, setRenewalFormData] = useState({
    membershipType: 'Socio',
    startDate: new Date().toISOString().split('T')[0],
    endDate: '',
    paymentMethod: 'efectivo',
    paymentAmount: 55000,
    paymentNotes: ''
  })
  const [showChangeMembershipModal, setShowChangeMembershipModal] = useState(false)
  const [changeMembershipFormData, setChangeMembershipFormData] = useState({
    membershipType: '',
    startDate: '',
    endDate: '',
    status: 'active',
    paymentMethod: 'efectivo',
    paymentAmount: '',
    paymentNotes: ''
  })


  // Los arquetipos son filas, no una lista escrita en el código: el gym los renombra.
  useEffect(() => {
    supabase
      .from('arquetipos')
      .select('id, nombre, descripcion')
      .eq('is_active', true)
      .order('orden')
      .then(({ data }) => setArquetipos(data || []))
  }, [])
  useEffect(() => {
    fetchSellers()
    fetchMembershipPlans()
  }, [])

  useEffect(() => {
    fetchUsers()
  }, [sedeId])

  useEffect(() => {
    filterUsers()
  }, [users, searchTerm, membershipFilter, statusFilter])

  // Saldo de caja — sólo cuando se abre la ficha de un socio puntual.
  useEffect(() => {
    if (!selectedUser?.id) {
      setSaldoCaja(null)
      return
    }
    let cancelado = false
    cajaService.saldoSocio(selectedUser.id)
      .then((saldo) => { if (!cancelado) setSaldoCaja(saldo) })
      .catch((error) => console.error('Error fetching saldo de caja:', error))
    return () => { cancelado = true }
  }, [selectedUser?.id])

  // Riesgo de abandono — mismo patrón que el saldo: se pide sólo cuando se abre una ficha.
  useEffect(() => {
    if (!selectedUser?.id) {
      setRiesgoSocio(null)
      return
    }
    let cancelado = false
    usersService.getRiesgo(selectedUser.id)
      .then((riesgo) => { if (!cancelado) setRiesgoSocio(riesgo) })
      .catch((error) => console.error('Error fetching riesgo del socio:', error))
    return () => { cancelado = true }
  }, [selectedUser?.id])

  const fetchUsers = async () => {
    try {
      const response = await usersService.getUsers(sedeId)
      setUsers(response.data || [])
    } catch (error) {
      console.error('Error fetching users:', error)
    } finally {
      setLoading(false)
    }
  }

  const fetchSellers = async () => {
    try {
      const response = await sellersService.getSellers()
      setSellers(response.data || [])
    } catch (error) {
      console.error('Error fetching sellers:', error)
    }
  }

  const getSellerName = (sellerId) => {
    if (!sellerId) return 'Sin asignar'
    const seller = sellers.find(s => s.id === sellerId)
    return seller ? `${seller.first_name} ${seller.last_name}` : 'Sin asignar'
  }

  const fetchMembershipPlans = async () => {
    try {
      const response = await membershipPlansService.getPlans()
      setMembershipPlans(response.data || [])
    } catch (error) {
      console.error('Error fetching membership plans:', error)
    }
  }

  // Get price based on selected plan and payment method
  const getCalculatedPrice = (planName, paymentMethod) => {
    const plan = membershipPlans.find(p => p.name === planName)
    if (!plan) return 0
    const price = membershipPlansService.getPriceForPaymentMethod(plan, paymentMethod)
    return price || plan.price || 0
  }

  // Handle create form change with auto-price
  const handleCreateFormChange = (field, value) => {
    const newFormData = { ...createFormData, [field]: value }
    
    // Auto-calculate price when membership type or payment method changes
    if (field === 'membershipType' || field === 'paymentMethod') {
      const planName = field === 'membershipType' ? value : createFormData.membershipType
      const method = field === 'paymentMethod' ? value : createFormData.paymentMethod
      const calculatedPrice = getCalculatedPrice(planName, method)
      newFormData.paymentAmount = calculatedPrice
    }
    
    setCreateFormData(newFormData)
  }

  // Handle renewal form change with auto-price
  const handleRenewalFormChange = (field, value) => {
    const newFormData = { ...renewalFormData, [field]: value }
    
    // Auto-calculate price when membership type or payment method changes
    if (field === 'membershipType' || field === 'paymentMethod') {
      const planName = field === 'membershipType' ? value : renewalFormData.membershipType
      const method = field === 'paymentMethod' ? value : renewalFormData.paymentMethod
      const calculatedPrice = getCalculatedPrice(planName, method)
      newFormData.paymentAmount = calculatedPrice
    }
    
    setRenewalFormData(newFormData)
  }

  // Handle change membership form with auto-price
  const handleChangeMembershipFormChange = (field, value) => {
    const newFormData = { ...changeMembershipFormData, [field]: value }
    
    // Auto-calculate price when membership type or payment method changes
    if (field === 'membershipType' || field === 'paymentMethod') {
      const planName = field === 'membershipType' ? value : changeMembershipFormData.membershipType
      const method = field === 'paymentMethod' ? value : changeMembershipFormData.paymentMethod
      const calculatedPrice = getCalculatedPrice(planName, method)
      if (calculatedPrice !== undefined && calculatedPrice !== null) {
        newFormData.paymentAmount = calculatedPrice
      }
    }
    
    setChangeMembershipFormData(newFormData)
  }

  const filterUsers = () => {
    let filtered = users

    if (searchTerm) {
      const search = searchTerm.toLowerCase()
      filtered = filtered.filter(user => {
        const fullName = `${user.firstName} ${user.lastName}`.toLowerCase()
        return (
          fullName.includes(search) ||
          user.firstName.toLowerCase().includes(search) ||
          user.lastName.toLowerCase().includes(search) ||
          user.email.toLowerCase().includes(search) ||
          user.phone.includes(searchTerm) ||
          (user.dni && user.dni.includes(searchTerm))
        )
      })
    }

    if (membershipFilter !== 'all') {
      filtered = filtered.filter(user => user.membershipType === membershipFilter)
    }

    if (statusFilter !== 'all') {
      filtered = filtered.filter(user => user.membershipStatus === statusFilter)
    }

    setFilteredUsers(filtered)
  }

  const handleDeleteUser = async (userId) => {
    if (window.confirm('¿Estás seguro de que quieres eliminar este usuario?')) {
      try {
        await usersService.deleteUser(userId)
        setUsers(users.filter(user => user.id !== userId))
        toast.success('Usuario eliminado exitosamente')
      } catch (error) {
        console.error('Error deleting user:', error)
        toast.error('Error al eliminar usuario')
      }
    }
  }

  const handleCreateUser = async () => {
    // Validate required fields
    if (!createFormData.firstName || !createFormData.email || !createFormData.phone || 
        !createFormData.trainingGoal || !createFormData.membershipType || 
        !createFormData.startDate || !createFormData.endDate) {
      toast.error('Por favor completa todos los campos requeridos')
      return
    }

    try {
      const paymentData = createFormData.createPayment ? {
        createPayment: true,
        amount: createFormData.paymentAmount,
        paymentMethod: createFormData.paymentMethod,
        paymentDate: new Date().toISOString(),
        notes: createFormData.paymentNotes
      } : null

      const response = await usersService.createUser({ ...createFormData, locationId: sedeId }, paymentData)
      setUsers([response.data, ...users])
      setShowCreateModal(false)
      // Reset form
      const today = new Date()
      const endDate = new Date(today)
      endDate.setMonth(endDate.getMonth() + 1)
      setCreateFormData({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        trainingGoal: '',
        membershipType: 'mensual',
        startDate: today.toISOString().split('T')[0],
        endDate: endDate.toISOString().split('T')[0],
        emergencyContact: '',
        emergencyPhone: '',
        medicalNotes: '',
        notes: '',
        createPayment: true,
        paymentMethod: 'efectivo',
        paymentAmount: 60000,
        paymentNotes: ''
      })
      toast.success('Usuario creado exitosamente')
    } catch (error) {
      console.error('Error creating user:', error)
      
      // Check if it's a duplicate email error
      if (error?.code === '23505' || error?.message?.includes('users_email_key') || error?.message?.includes('duplicate key')) {
        toast.error('Este email ya está en uso')
        
        // Find the existing user with this email and open their sidecart
        const existingUser = users.find(u => u.email.toLowerCase() === createFormData.email.toLowerCase())
        if (existingUser) {
          setShowCreateModal(false)
          setSelectedUser(existingUser)
          setEditFormData({
            firstName: existingUser.firstName || '',
            lastName: existingUser.lastName || '',
            email: existingUser.email || '',
            phone: existingUser.phone || '',
            dni: existingUser.dni || '',
            dateOfBirth: existingUser.dateOfBirth || '',
            trainingGoal: existingUser.trainingGoal || '',
            membershipType: existingUser.membershipType || '',
            emergencyContact: existingUser.emergencyContact || '',
            emergencyPhone: existingUser.emergencyPhone || '',
            medicalNotes: existingUser.medicalNotes || '',
            contraindicaciones: existingUser.contraindicaciones || [],
            arquetipoId: existingUser.arquetipo_id ?? existingUser.arquetipoId ?? null,
            notes: existingUser.notes || '',
            assignedSellerId: existingUser.assignedSellerId || null
          })
          setHasChanges(false)
          setShowSidePanel(true)
        }
      } else {
        toast.error('Error al crear usuario')
      }
    }
  }

  const handleFormChange = (field, value) => {
    const newFormData = { ...editFormData, [field]: value }
    setEditFormData(newFormData)
    
    // Check if there are changes (handle null values properly)
    const hasAnyChanges = Object.keys(newFormData).some(key => {
      const newValue = newFormData[key]
      const oldValue = selectedUser[key]
      // Handle null/undefined/empty string comparisons
      const normalizedNew = newValue === null || newValue === undefined ? '' : newValue
      const normalizedOld = oldValue === null || oldValue === undefined ? '' : oldValue
      return normalizedNew !== normalizedOld
    })
    setHasChanges(hasAnyChanges)
  }

  const handleSaveEdit = async () => {
    try {
      await usersService.updateUser(selectedUser.id, editFormData)
      setUsers(users.map(u => 
        u.id === selectedUser.id 
          ? { ...u, ...editFormData }
          : u
      ))
      setSelectedUser({ ...selectedUser, ...editFormData })
      setHasChanges(false)
      toast.success('Usuario actualizado exitosamente!')
      setShowSidePanel(false)
    } catch (error) {
      console.error('Error updating user:', error)
      toast.error(error?.message || 'Error al actualizar usuario.')
    }
  }

  const handleStatusChange = async (userId, newStatus) => {
    // If changing to "no-renueva", ask for reason
    if (newStatus === 'no-renueva') {
      setReasonData({
        userId,
        newStatus,
        reason: ''
      })
      setShowReasonModal(true)
      return
    }

    // For other statuses, update directly
    try {
      await usersService.updateUser(userId, { membershipStatus: newStatus })
      setUsers(users.map(user => 
        user.id === userId 
          ? { ...user, membershipStatus: newStatus }
          : user
      ))
      toast.success('Estado actualizado')
    } catch (error) {
      console.error('Error updating user status:', error)
      toast.error('Error al actualizar estado')
    }
  }

  const handleConfirmStatusWithReason = async () => {
    if (!reasonData.reason.trim()) {
      toast.error('Por favor ingresa una razón')
      return
    }

    try {
      await usersService.updateUser(reasonData.userId, { 
        membershipStatus: reasonData.newStatus,
        nonRenewalReason: reasonData.reason
      })
      setUsers(users.map(user => 
        user.id === reasonData.userId 
          ? { ...user, membershipStatus: reasonData.newStatus, nonRenewalReason: reasonData.reason }
          : user
      ))
      setShowReasonModal(false)
      setReasonData({ userId: null, newStatus: '', reason: '' })
      toast.success('Estado actualizado')
    } catch (error) {
      console.error('Error updating user status:', error)
      toast.error('Error al actualizar estado')
    }
  }

  const handleExport = async () => {
    try {
      const response = await usersService.getUsers(sedeId)
      const usersData = response.data || []
      
      const csvContent = [
        ['Nombre', 'Apellido', 'Email', 'Teléfono', 'Membresía', 'Estado', 'Inicio', 'Fin'],
        ...usersData.map(user => [
          user.firstName,
          user.lastName,
          user.email,
          user.phone,
          user.membershipType,
          user.membershipStatus,
          user.startDate,
          user.endDate
        ])
      ].map(row => row.join(',')).join('\n')

      const blob = new Blob([csvContent], { type: 'text/csv' })
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `users-tecnofit-${new Date().toISOString().split('T')[0]}.csv`
      a.click()
      window.URL.revokeObjectURL(url)
    } catch (error) {
      console.error('Error exporting users:', error)
    }
  }

  const getMembershipLabel = (type) => {
    const types = {
      'mensual': 'Mensual',
      'trimestral': 'Trimestral',
      'semestral': 'Semestral',
      'anual': 'Anual'
    }
    return types[type] || type
  }

  const getStatusColor = (status) => {
    switch (status) {
      // English values from database
      case 'active': return 'status-convertido'
      case 'expired': return 'status-contactado'
      case 'cancelled': return 'status-perdido'
      // Legacy Spanish values
      case 'activo': return 'status-convertido'
      case 'inactivo': return 'bg-bg-surface text-text-secondary border border-border-default'
      case 'suspendido': return 'status-perdido'
      case 'vencido': return 'status-contactado'
      default: return 'bg-bg-surface text-text-secondary border border-border-default'
    }
  }

  const getStatusLabel = (status) => {
    const statuses = {
      // English values from database
      'active': 'Activo',
      'expired': 'Vencido',
      'cancelled': 'Cancelado',
      // Legacy Spanish values (just in case)
      'activo': 'Activo',
      'inactivo': 'Inactivo',
      'suspendido': 'Suspendido',
      'vencido': 'Vencido',
      'no-renueva': 'No Renueva'
    }
    return statuses[status] || status
  }

  const handleRenewMembership = async () => {
    // Validate required fields
    if (!renewalFormData.membershipType || !renewalFormData.startDate || !renewalFormData.endDate) {
      toast.error('Por favor completa todos los campos requeridos')
      return
    }

    try {
      const paymentData = {
        amount: parseFloat(renewalFormData.paymentAmount) || 0,
        paymentMethod: renewalFormData.paymentMethod,
        paymentDate: new Date().toISOString(),
        notes: renewalFormData.paymentNotes || 'Renovación de membresía'
      }

      await membershipsService.renewMembership(
        selectedUser.id,
        selectedUser.currentMembershipId,
        renewalFormData,
        paymentData
      )

      setShowRenewalModal(false)
      setRenewalFormData({
        membershipType: 'mensual',
        startDate: new Date().toISOString().split('T')[0],
        endDate: '',
        paymentMethod: 'efectivo',
        paymentAmount: '',
        paymentNotes: ''
      })

      // Log the membership renewal
      try {
        const performedBy = await getCurrentUserForLogging()
        await logsService.logMembershipRenewed(
          selectedUser.currentMembershipId,
          null, // New membership ID will be set by the service
          selectedUser.id,
          `${selectedUser.firstName} ${selectedUser.lastName}`,
          {
            type: renewalFormData.membershipType,
            startDate: renewalFormData.startDate,
            endDate: renewalFormData.endDate,
            paymentMethod: renewalFormData.paymentMethod,
            paymentAmount: renewalFormData.paymentAmount
          },
          performedBy
        )
      } catch (logError) {
        console.error('Error logging membership renewal:', logError)
      }

      fetchUsers()
      toast.success('Membresía renovada exitosamente')
    } catch (error) {
      console.error('Error renewing membership:', error)
      toast.error('Error al renovar membresía')
    }
  }

  const handleChangeMembership = async () => {
    // Validate required fields
    if (!changeMembershipFormData.membershipType || !changeMembershipFormData.startDate || !changeMembershipFormData.endDate) {
      toast.error('Por favor completa todos los campos requeridos')
      return
    }

    // Save the data for logging BEFORE resetting the form
    const newMembershipData = {
      membershipType: changeMembershipFormData.membershipType,
      startDate: changeMembershipFormData.startDate,
      endDate: changeMembershipFormData.endDate,
      status: changeMembershipFormData.status
    }
    const oldMembershipData = {
      type: selectedUser.membershipType,
      startDate: selectedUser.membershipStartDate,
      endDate: selectedUser.membershipEndDate,
      status: selectedUser.membershipStatus
    }
    const userInfo = {
      id: selectedUser.id,
      membershipId: selectedUser.currentMembershipId,
      name: `${selectedUser.firstName} ${selectedUser.lastName}`
    }

    try {
      // Update the user's membership directly
      await usersService.updateUser(selectedUser.id, {
        membershipType: newMembershipData.membershipType,
        membershipStartDate: newMembershipData.startDate,
        membershipEndDate: newMembershipData.endDate,
        membershipStatus: newMembershipData.status
      })

      // If there's a current membership, update it as well
      if (selectedUser.currentMembershipId) {
        await membershipsService.updateMembership(selectedUser.currentMembershipId, {
          membershipType: newMembershipData.membershipType,
          startDate: newMembershipData.startDate,
          endDate: newMembershipData.endDate,
          status: newMembershipData.status,
          updateUser: true
        })
      }

      // Log the membership change BEFORE resetting state
      try {
        const performedBy = await getCurrentUserForLogging()
        await logsService.logMembershipChanged(
          userInfo.membershipId,
          userInfo.id,
          userInfo.name,
          oldMembershipData,
          {
            type: newMembershipData.membershipType,
            startDate: newMembershipData.startDate,
            endDate: newMembershipData.endDate,
            status: newMembershipData.status
          },
          performedBy
        )
      } catch (logError) {
        console.error('Error logging membership change:', logError)
      }

      // Reset form state after logging
      setShowChangeMembershipModal(false)
      setChangeMembershipFormData({
        membershipType: '',
        startDate: '',
        endDate: '',
        status: 'active'
      })

      toast.success('Membresía actualizada exitosamente')
      fetchUsers()
    } catch (error) {
      console.error('Error changing membership:', error)
      toast.error('Error al cambiar la membresía')
    }
  }

  const getTrainingGoalLabel = (goal) => {
    const goals = {
      // Database enum values
      'weight_loss': 'Pérdida de peso',
      'muscle_gain': 'Aumento de masa muscular',
      'general_fitness': 'Fitness general',
      'sports_performance': 'Rendimiento deportivo',
      'rehabilitation': 'Rehabilitación'
    }
    return goals[goal] || goal
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-brand border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">Usuarios</h1>
          <p className="text-sm text-text-secondary mt-1">Administra tus clientes activos y sus membresías</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => setShowCreateModal(true)}
            className="btn-primary flex items-center gap-2"
          >
            <PlusIcon className="h-4 w-4" />
            Crear Usuario
          </button>
          <button
            onClick={handleExport}
            className="btn-secondary flex items-center gap-2"
          >
            <ArrowDownTrayIcon className="h-4 w-4" />
            Exportar CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="form-label">Buscar</label>
            <div className="relative">
              <MagnifyingGlassIcon className="h-5 w-5 absolute left-3 top-1/2 transform -translate-y-1/2 text-text-tertiary" />
              <input
                type="text"
                className="form-input pl-10"
                placeholder="Buscar por nombre, email o teléfono..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="form-label">Tipo de membresía</label>
            <select
              className="form-input"
              value={membershipFilter}
              onChange={(e) => setMembershipFilter(e.target.value)}
            >
              <option value="all">Todas</option>
              <option value="mensual">Mensual</option>
              <option value="trimestral">Trimestral</option>
              <option value="semestral">Semestral</option>
              <option value="anual">Anual</option>
            </select>
          </div>
          <div>
            <label className="form-label">Estado</label>
            <select
              className="form-input"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">Todos</option>
              <option value="active">Activo</option>
              <option value="expired">Vencido</option>
              <option value="cancelled">Cancelado</option>
            </select>
          </div>
        </div>
      </div>

      {/* Users Table */}
      <div className="card" style={{ height: 600, width: '100%' }}>
        <DataGrid
          rows={filteredUsers}
          columns={[
            {
              field: 'fullName',
              headerName: 'Usuario',
              width: 200,
              valueGetter: (value, row) => `${row.firstName || ''} ${row.lastName || ''}`,
              renderCell: (params) => (
                <div className="flex items-center">
                  <div className="h-8 w-8 bg-brand/10 rounded-full flex items-center justify-center mr-3">
                    <span className="text-brand font-medium text-sm">
                      {params.row.firstName?.charAt(0) || 'U'}
                    </span>
                  </div>
                  <span>{params.value}</span>
                </div>
              )
            },
            {
              field: 'email',
              headerName: 'Email',
              width: 220,
              editable: false
            },
            {
              field: 'dni',
              headerName: 'DNI',
              width: 120,
              editable: false,
              valueGetter: (value) => value || '-'
            },
            {
              field: 'dateOfBirth',
              headerName: 'F. Nacimiento',
              width: 130,
              editable: false,
              valueFormatter: (value) => formatDateSafe(value)
            },
            {
              field: 'phone',
              headerName: 'Teléfono',
              width: 150,
              editable: true
            },
            {
              field: 'membershipType',
              headerName: 'Membresía',
              width: 150,
              valueGetter: (value) => getMembershipLabel(value)
            },
            {
              field: 'membershipStatus',
              headerName: 'Estado',
              width: 150,
              editable: true,
              type: 'singleSelect',
              valueOptions: [
                { value: 'active', label: 'Activo' },
                { value: 'expired', label: 'Vencido' },
                { value: 'cancelled', label: 'Cancelado' }
              ],
              renderCell: (params) => (
                <span className={`status-badge ${getStatusColor(params.value)}`}>
                  {getStatusLabel(params.value)}
                </span>
              )
            },
            {
              field: 'assignedSellerId',
              headerName: 'Vendedor',
              width: 150,
              renderCell: (params) => (
                <span className="text-text-secondary text-sm">
                  {getSellerName(params.value)}
                </span>
              )
            },
            {
              field: 'membershipStartDate',
              headerName: 'Inicio',
              width: 120,
              valueFormatter: (value) => formatDateSafe(value)
            },
            {
              field: 'membershipEndDate',
              headerName: 'Fin',
              width: 120,
              valueFormatter: (value) => formatDateSafe(value)
            },
            {
              field: 'actions',
              headerName: 'Acciones',
              width: 100,
              sortable: false,
              renderCell: (params) => (
                <div className="flex space-x-2">
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      handleDeleteUser(params.row.id)
                    }}
                    className="p-1.5 text-error hover:bg-error/10 rounded transition-colors"
                    title="Eliminar"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </div>
              )
            }
          ]}
          initialState={{
            pagination: {
              paginationModel: { page: 0, pageSize: 10 },
            },
          }}
          pageSizeOptions={[10, 25, 50]}
          onRowClick={(params) => {
            setSelectedUser(params.row)
            setEditFormData({
              firstName: params.row.firstName || '',
              lastName: params.row.lastName || '',
              email: params.row.email || '',
              phone: params.row.phone || '',
              dni: params.row.dni || '',
              dateOfBirth: params.row.dateOfBirth || '',
              emergencyContact: params.row.emergencyContact || '',
              emergencyPhone: params.row.emergencyPhone || '',
              medicalNotes: params.row.medicalNotes || '',
            contraindicaciones: params.row.contraindicaciones || [],
            arquetipoId: params.row.arquetipo_id ?? params.row.arquetipoId ?? null,
              notes: params.row.notes || '',
              assignedSellerId: params.row.assignedSellerId || null
            })
            setHasChanges(false)
            setShowSidePanel(true)
          }}
          processRowUpdate={async (newRow, oldRow) => {
            // Handle status change with reason if needed
            if (newRow.membershipStatus !== oldRow.membershipStatus && newRow.membershipStatus === 'no-renueva') {
              setReasonData({
                userId: newRow.id,
                newStatus: 'no-renueva',
                reason: ''
              })
              setShowReasonModal(true)
              return oldRow // Return old row, will update after reason is provided
            }
            
            // Handle other edits
            try {
              await usersService.updateUser(newRow.id, {
                firstName: newRow.firstName,
                lastName: newRow.lastName,
                phone: newRow.phone,
                membershipStatus: newRow.membershipStatus
              })
              setUsers(users.map(u => u.id === newRow.id ? newRow : u))
              toast.success('Usuario actualizado')
              return newRow
            } catch (error) {
              console.error('Error updating user:', error)
              toast.error('Error al actualizar usuario')
              return oldRow
            }
          }}
          onProcessRowUpdateError={(error) => {
            console.error('Error processing row update:', error)
            toast.error('Error al actualizar')
          }}
          sx={dataGridStyles}
        />
      </div>

      {/* User Detail Side Panel */}
      {showSidePanel && selectedUser && (
        <>
          {/* Backdrop */}
          <div 
            className="fixed inset-0 bg-white/70 backdrop-blur-[2px] z-40 animate-fade-in"
            onClick={() => setShowSidePanel(false)}
          />
          
          {/* Side Panel */}
          <div className="fixed inset-0 sm:inset-y-4 sm:right-4 sm:left-auto w-full sm:max-w-xl bg-white sm:rounded-2xl z-50 flex flex-col overflow-hidden animate-slide-in-right shadow-[0_10px_40px_-12px_rgba(17,24,39,0.18)] ring-1 ring-black/5">
            {/* Header - Fixed */}
            <div className="p-6 border-b border-border-default shrink-0">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold text-text-primary">
                  Detalles del Usuario
                </h3>
                <button
                  onClick={() => setShowSidePanel(false)}
                  className="text-text-tertiary hover:text-text-secondary"
                >
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
              <div className="flex items-center gap-2 mt-2">
                <p className="text-sm text-text-secondary truncate">
                  {selectedUser.firstName} {selectedUser.lastName}
                </p>
                <RiesgoBadge
                  riesgo={riesgoSocio?.risk_bucket}
                  dias={riesgoSocio?.days_since_last_visit}
                  mostrarSinDatos
                />
              </div>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto p-6">
              {/* Biblioteca de rutinas: qué entrena hoy, su rutina personalizada y la anterior */}
              <LineaRutinas userId={selectedUser.id} />

              {/* User Info - Editable Fields */}
              <div className="space-y-4">
                <div>
                  <label className="form-label">Email</label>
                  <input
                    type="email"
                    className="form-input"
                    value={editFormData.email ?? ''}
                    onChange={(e) => handleFormChange('email', e.target.value)}
                  />
                </div>

                <div className="border-t border-border-default pt-4">
                  <label className="form-label">Nombre</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editFormData.firstName}
                    onChange={(e) => handleFormChange('firstName', e.target.value)}
                  />
                </div>

                <div>
                  <label className="form-label">Apellido</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editFormData.lastName}
                    onChange={(e) => handleFormChange('lastName', e.target.value)}
                  />
                </div>

                <div>
                  <label className="form-label">Teléfono</label>
                  <input
                    type="tel"
                    className="form-input"
                    value={editFormData.phone}
                    onChange={(e) => handleFormChange('phone', e.target.value)}
                  />
                </div>

                <div>
                  <label className="form-label">DNI</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editFormData.dni}
                    onChange={(e) => handleFormChange('dni', e.target.value)}
                  />
                </div>

                <div>
                  <label className="form-label">Fecha de Nacimiento</label>
                  <input
                    type="date"
                    className="form-input"
                    value={editFormData.dateOfBirth}
                    onChange={(e) => handleFormChange('dateOfBirth', e.target.value)}
                  />
                </div>

                <div className="border-t border-border-default pt-4">
                  <label className="form-label">Vendedor Asignado</label>
                  <select
                    value={editFormData.assignedSellerId || ''}
                    onChange={(e) => handleFormChange('assignedSellerId', e.target.value || null)}
                    className="form-select w-full"
                  >
                    <option value="">Sin asignar</option>
                    {sellers.map(seller => (
                      <option key={seller.id} value={seller.id}>
                        {seller.first_name} {seller.last_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="border-t border-border-default pt-4">
                  <label className="text-sm font-medium text-text-tertiary">Objetivo de entrenamiento</label>
                  <p className="text-text-primary">
                    {getTrainingGoalLabel(selectedUser.trainingGoal)}
                  </p>
                </div>

                <div className="border-t border-border-default pt-4">
                  <label className="text-sm font-medium text-text-tertiary">Membresía</label>
                  <p className="text-lg font-medium text-text-primary">
                    {getMembershipLabel(selectedUser.membershipType)}
                  </p>
                  <p className="text-sm text-text-secondary mt-1">
                    Estado: {getStatusLabel(selectedUser.membershipStatus)}
                  </p>
                </div>

                {saldoCaja > 0 && (
                  <div className="border-t border-border-default pt-4">
                    <label className="text-sm font-medium text-text-tertiary">Deuda de caja</label>
                    <p className="text-lg font-medium text-warning">{formatARS(saldoCaja)}</p>
                    <p className="text-xs text-text-tertiary mt-0.5">Ventas de mostrador fiadas, sin cobrar — se cobran desde Deuda</p>
                  </div>
                )}

                <div className="border-t border-border-default pt-4">
                  <label className="text-sm font-medium text-text-tertiary">Período de membresía</label>
                  <p className="text-text-primary">
                    {formatDateSafe(selectedUser.startDate || selectedUser.membershipStartDate)}
                  </p>
                  <p className="text-text-secondary text-sm">
                    hasta {formatDateSafe(selectedUser.endDate || selectedUser.membershipEndDate)}
                  </p>
                </div>

                <div className="border-t border-border-default pt-4">
                  <label className="form-label">Contacto de Emergencia</label>
                  <input
                    type="text"
                    className="form-input"
                    value={editFormData.emergencyContact}
                    onChange={(e) => handleFormChange('emergencyContact', e.target.value)}
                  />
                </div>

                <div>
                  <label className="form-label">Teléfono de Emergencia</label>
                  <input
                    type="tel"
                    className="form-input"
                    value={editFormData.emergencyPhone}
                    onChange={(e) => handleFormChange('emergencyPhone', e.target.value)}
                  />
                </div>

                <div>
                  <label className="form-label">Notas Médicas</label>
                  <textarea
                    className="form-input"
                    rows="3"
                    value={editFormData.medicalNotes}
                    onChange={(e) => handleFormChange('medicalNotes', e.target.value)}
                  />
                </div>

                {/*
                  Debajo de la nota médica a propósito: es la misma información, una en las
                  palabras del coach y otra en las que el motor de rutinas puede leer.
                */}
                <SelectorContraindicaciones
                  valor={editFormData.contraindicaciones}
                  onChange={(v) => handleFormChange('contraindicaciones', v)}
                />

                {/*
                  Las contraindicaciones dicen qué no puede hacer; el arquetipo, hasta dónde
                  llevarlo. Van juntas porque son las dos cosas que el motor lee del socio.
                */}
                <div>
                  <label className="form-label">Arquetipo</label>
                  <select
                    className="form-select"
                    value={editFormData.arquetipoId || ''}
                    onChange={(e) => handleFormChange('arquetipoId', e.target.value || null)}
                  >
                    <option value="">Sin arquetipo</option>
                    {arquetipos.map((a) => (
                      <option key={a.id} value={a.id}>{a.nombre}</option>
                    ))}
                  </select>
                  <p className="text-xs text-text-tertiary mt-1">
                    {arquetipos.find((a) => String(a.id) === String(editFormData.arquetipoId))
                      ?.descripcion ||
                      'A qué se parece este socio. El motor lo usa para no ofrecerle lo que todavía le queda grande.'}
                  </p>
                </div>

                <div>
                  <label className="form-label">Notas</label>
                  <textarea
                    className="form-input"
                    rows="3"
                    value={editFormData.notes}
                    onChange={(e) => handleFormChange('notes', e.target.value)}
                  />
                </div>

                <div className="border-t border-border-default pt-4">
                  <label className="text-sm font-medium text-text-tertiary">Fecha de conversión</label>
                  <p className="text-text-primary">
                    {new Date(selectedUser.convertedAt).toLocaleString('es-AR', { hour12: false })}
                  </p>
                </div>

                {/* UTM Parameters */}
                {(selectedUser.utmSource || selectedUser.utmMedium || selectedUser.utmCampaign || selectedUser.utmTerm || selectedUser.utmContent) && (
                  <div className="border-t border-border-default pt-4">
                    <label className="text-sm font-medium text-text-tertiary mb-2 block">Parámetros UTM</label>
                    <div className="bg-bg-surface rounded-lg p-3 space-y-2 text-sm">
                      {selectedUser.utmSource && (
                        <div className="flex justify-between">
                          <span className="text-text-secondary">Source:</span>
                          <span className="font-medium text-text-primary">{selectedUser.utmSource}</span>
                        </div>
                      )}
                      {selectedUser.utmMedium && (
                        <div className="flex justify-between">
                          <span className="text-text-secondary">Medium:</span>
                          <span className="font-medium text-text-primary">{selectedUser.utmMedium}</span>
                        </div>
                      )}
                      {selectedUser.utmCampaign && (
                        <div className="flex justify-between">
                          <span className="text-text-secondary">Campaign:</span>
                          <span className="font-medium text-text-primary">{selectedUser.utmCampaign}</span>
                        </div>
                      )}
                      {selectedUser.utmTerm && (
                        <div className="flex justify-between">
                          <span className="text-text-secondary">Term:</span>
                          <span className="font-medium text-text-primary">{selectedUser.utmTerm}</span>
                        </div>
                      )}
                      {selectedUser.utmContent && (
                        <div className="flex justify-between">
                          <span className="text-text-secondary">Content:</span>
                          <span className="font-medium text-text-primary">{selectedUser.utmContent}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Activity Logs */}
                <div className="pt-4">
                  <LogsTimeline userId={selectedUser.id} limit={10} />
                </div>
              </div>

            </div>

            {/* Actions - Fixed Footer */}
            <div className="p-6 border-t border-border-default bg-bg-secondary shrink-0">
              <div className="space-y-3">
                {hasChanges && (
                  <button
                    onClick={handleSaveEdit}
                    className="btn-primary w-full"
                  >
                    Confirmar edición
                  </button>
                )}
                <button
                  onClick={() => {
                    // Status is already in English in the database ('active', 'expired', 'cancelled')
                    const status = selectedUser.membershipStatus || 'active'
                    setChangeMembershipFormData({
                      membershipType: selectedUser.membershipType || '',
                      startDate: selectedUser.membershipStartDate || '',
                      endDate: selectedUser.membershipEndDate || '',
                      status: status
                    })
                    setShowChangeMembershipModal(true)
                    setShowSidePanel(false)
                  }}
                  className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Cambiar Membresía
                </button>
                <button
                  onClick={() => {
                    // Calculate dates: start = today, end = 1 month from today
                    const today = new Date()
                    const endDate = new Date(today)
                    endDate.setMonth(endDate.getMonth() + 1)
                    
                    // Get price for current membership type
                    const currentType = selectedUser.membershipType || 'mensual'
                    const calculatedPrice = getCalculatedPrice(currentType, 'efectivo')
                    
                    setRenewalFormData({
                      membershipType: currentType,
                      startDate: today.toISOString().split('T')[0],
                      endDate: endDate.toISOString().split('T')[0],
                      paymentMethod: 'efectivo',
                      paymentAmount: calculatedPrice ?? 0,
                      paymentNotes: ''
                    })
                    setShowRenewalModal(true)
                    setShowSidePanel(false)
                  }}
                  className="w-full px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
                >
                  Renovar Membresía
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Reason Modal */}
      {showReasonModal && (
        <>
          <div 
            className="fixed inset-0 bg-white/70 backdrop-blur-[2px] z-[70]"
            onClick={() => setShowReasonModal(false)}
          />
          <div className="fixed inset-0 sm:inset-y-4 sm:right-4 sm:left-auto w-full sm:max-w-md bg-white sm:rounded-2xl z-[70] flex flex-col overflow-hidden animate-slide-in-right shadow-[0_10px_40px_-12px_rgba(17,24,39,0.18)] ring-1 ring-black/5 p-6">
            <h3 className="text-lg font-bold text-text-primary mb-4">
              ¿Por qué no renueva?
            </h3>
            <textarea
              className="form-input w-full"
              rows="4"
              placeholder="Ingresa la razón..."
              value={reasonData.reason}
              onChange={(e) => setReasonData({...reasonData, reason: e.target.value})}
            />
            <div className="mt-4 flex justify-end space-x-3">
              <button
                onClick={() => {
                  setShowReasonModal(false)
                  setReasonData({ userId: null, newStatus: '', reason: '' })
                }}
                className="btn-secondary"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmStatusWithReason}
                className="btn-primary"
              >
                Confirmar
              </button>
            </div>
          </div>
        </>
      )}

      {/* Create User Modal */}
      {showCreateModal && (
        <>
          <div 
            className="fixed inset-0 bg-white/70 backdrop-blur-[2px] z-[70]"
            onClick={() => setShowCreateModal(false)}
          />
          <div className="fixed inset-0 sm:inset-y-4 sm:right-4 sm:left-auto w-full sm:max-w-3xl bg-white sm:rounded-2xl z-[70] flex flex-col overflow-hidden animate-slide-in-right shadow-[0_10px_40px_-12px_rgba(17,24,39,0.18)] ring-1 ring-black/5">
            {/* Header - Fixed */}
            <div className="p-6 border-b border-border-default shrink-0">
              <h3 className="text-xl font-bold text-text-primary">
                Crear Nuevo Usuario
              </h3>
            </div>
            
            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto p-6">
              <div className="space-y-4">
                {/* Personal Info */}
                <div className="border-b border-border-default pb-4">
                  <h4 className="font-semibold text-text-primary mb-3">Información Personal</h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="form-label">Nombre *</label>
                      <input
                        type="text"
                        className="form-input"
                        value={createFormData.firstName}
                        onChange={(e) => setCreateFormData({...createFormData, firstName: e.target.value})}
                        placeholder="Juan"
                      />
                    </div>
                    <div>
                      <label className="form-label">Apellido</label>
                      <input
                        type="text"
                        className="form-input"
                        value={createFormData.lastName}
                        onChange={(e) => setCreateFormData({...createFormData, lastName: e.target.value})}
                        placeholder="Pérez"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 mt-4">
                    <div>
                      <label className="form-label">Email *</label>
                      <input
                        type="email"
                        className="form-input"
                        value={createFormData.email}
                        onChange={(e) => setCreateFormData({...createFormData, email: e.target.value})}
                        placeholder="juan@example.com"
                      />
                    </div>
                    <div>
                      <label className="form-label">Teléfono *</label>
                      <input
                        type="tel"
                        className="form-input"
                        value={createFormData.phone}
                        onChange={(e) => setCreateFormData({...createFormData, phone: e.target.value})}
                        placeholder="+54 9 11 1234-5678"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 mt-4">
                    <div>
                      <label className="form-label">DNI</label>
                      <input
                        type="text"
                        className="form-input"
                        value={createFormData.dni || ''}
                        onChange={(e) => setCreateFormData({...createFormData, dni: e.target.value})}
                        placeholder="12345678"
                      />
                    </div>
                    <div>
                      <label className="form-label">Fecha de Nacimiento</label>
                      <input
                        type="date"
                        className="form-input"
                        value={createFormData.dateOfBirth || ''}
                        onChange={(e) => setCreateFormData({...createFormData, dateOfBirth: e.target.value})}
                      />
                    </div>
                  </div>

                  <div className="mt-4">
                    <label className="form-label">Objetivo de entrenamiento *</label>
                    <select
                      className="form-input"
                      value={createFormData.trainingGoal}
                      onChange={(e) => setCreateFormData({...createFormData, trainingGoal: e.target.value})}
                    >
                      <option value="">Seleccionar...</option>
                      <option value="weight_loss">Pérdida de peso</option>
                      <option value="muscle_gain">Aumento de masa muscular</option>
                      <option value="general_fitness">Fitness general</option>
                      <option value="sports_performance">Rendimiento deportivo</option>
                      <option value="rehabilitation">Rehabilitación</option>
                    </select>
                  </div>
                </div>

                {/* Membership & Payment Combined */}
                <div className="border-b border-border-default pb-4">
                  <h4 className="font-semibold text-text-primary mb-3">Membresía y Pago</h4>
                  
                  {/* Membership Selection */}
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <label className="form-label">Tipo de Membresía *</label>
                      <select
                        className="form-input"
                        value={createFormData.membershipType}
                        onChange={(e) => handleCreateFormChange('membershipType', e.target.value)}
                      >
                        {membershipPlans.map(plan => (
                          <option key={plan.id} value={plan.name}>
                            {plan.name} ({plan.durationMonths} {plan.durationMonths === 1 ? 'mes' : 'meses'})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="form-label">Fecha de Inicio *</label>
                      <input
                        type="date"
                        className="form-input"
                        value={createFormData.startDate}
                        onChange={(e) => {
                          const startDate = new Date(e.target.value)
                          const endDate = new Date(startDate)
                          endDate.setMonth(endDate.getMonth() + 1)
                          setCreateFormData({
                            ...createFormData, 
                            startDate: e.target.value,
                            endDate: endDate.toISOString().split('T')[0]
                          })
                        }}
                      />
                    </div>
                    <div>
                      <label className="form-label">Fecha de Fin *</label>
                      <input
                        type="date"
                        className="form-input"
                        value={createFormData.endDate}
                        onChange={(e) => setCreateFormData({...createFormData, endDate: e.target.value})}
                      />
                      <p className="text-xs text-text-tertiary mt-1">
                        Por defecto: 1 mes desde inicio
                      </p>
                    </div>
                  </div>

                  {/* Payment Section */}
                  <div className="mt-4 pt-4 border-t border-border-default">
                    <div className="mb-4">
                      <label className="flex items-center">
                        <input
                          type="checkbox"
                          checked={createFormData.createPayment}
                          onChange={(e) => setCreateFormData({...createFormData, createPayment: e.target.checked})}
                          className="h-4 w-4 text-brand focus:ring-brand border-border-default rounded"
                        />
                        <span className="ml-2 text-sm text-text-secondary">Registrar pago inicial</span>
                      </label>
                    </div>

                    {createFormData.createPayment && (
                      <div className="space-y-4 bg-bg-surface/50 p-4 rounded-lg">
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="form-label">Método de Pago *</label>
                            <select
                              className="form-input"
                              value={createFormData.paymentMethod}
                              onChange={(e) => handleCreateFormChange('paymentMethod', e.target.value)}
                            >
                              <option value="efectivo">Efectivo</option>
                              <option value="tarjeta">Tarjeta</option>
                              <option value="transferencia">Transferencia</option>
                              <option value="mercadopago">MercadoPago</option>
                              <option value="debito_automatico">Débito Automático</option>
                            </select>
                          </div>
                          <div>
                            <label className="form-label">Monto *</label>
                            <div className="relative">
                              <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-text-tertiary">$</span>
                              <input
                                type="number"
                                className="form-input pl-7"
                                value={createFormData.paymentAmount}
                                onChange={(e) => setCreateFormData({...createFormData, paymentAmount: e.target.value})}
                                placeholder="0"
                                step="1"
                              />
                            </div>
                            <p className="text-xs text-text-tertiary mt-1">
                              Precio sugerido. Editar para casos especiales.
                            </p>
                          </div>
                        </div>
                        <div>
                          <label className="form-label">Notas de Pago</label>
                          <textarea
                            className="form-input"
                            rows="2"
                            value={createFormData.paymentNotes}
                            onChange={(e) => setCreateFormData({...createFormData, paymentNotes: e.target.value})}
                            placeholder="Información adicional sobre el pago..."
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Emergency Contact */}
                <div className="border-b border-border-default pb-4">
                  <h4 className="font-semibold text-text-primary mb-3">Contacto de Emergencia</h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="form-label">Nombre del Contacto</label>
                      <input
                        type="text"
                        className="form-input"
                        value={createFormData.emergencyContact}
                        onChange={(e) => setCreateFormData({...createFormData, emergencyContact: e.target.value})}
                        placeholder="María Pérez"
                      />
                    </div>
                    <div>
                      <label className="form-label">Teléfono de Emergencia</label>
                      <input
                        type="tel"
                        className="form-input"
                        value={createFormData.emergencyPhone}
                        onChange={(e) => setCreateFormData({...createFormData, emergencyPhone: e.target.value})}
                        placeholder="+54 9 11 9876-5432"
                      />
                    </div>
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <h4 className="font-semibold text-text-primary mb-3">Notas</h4>
                  <div>
                    <label className="form-label">Notas Médicas</label>
                    <textarea
                      className="form-input"
                      rows="2"
                      value={createFormData.medicalNotes}
                      onChange={(e) => setCreateFormData({...createFormData, medicalNotes: e.target.value})}
                      placeholder="Condiciones médicas, lesiones, etc..."
                    />
                  </div>
                  <div className="mt-4">
                    <label className="form-label">Notas Generales</label>
                    <textarea
                      className="form-input"
                      rows="2"
                      value={createFormData.notes}
                      onChange={(e) => setCreateFormData({...createFormData, notes: e.target.value})}
                      placeholder="Información adicional..."
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Footer - Fixed/Sticky */}
            <div className="p-6 border-t border-border-default bg-bg-secondary shrink-0 flex justify-end space-x-3">
              <button
                onClick={() => {
                  setShowCreateModal(false)
                  const today = new Date()
                  const endDate = new Date(today)
                  endDate.setMonth(endDate.getMonth() + 1)
                  setCreateFormData({
                    firstName: '',
                    lastName: '',
                    email: '',
                    phone: '',
                    trainingGoal: '',
                    membershipType: 'mensual',
                    startDate: today.toISOString().split('T')[0],
                    endDate: endDate.toISOString().split('T')[0],
                    emergencyContact: '',
                    emergencyPhone: '',
                    medicalNotes: '',
                    notes: '',
                    createPayment: true,
                    paymentMethod: 'efectivo',
                    paymentAmount: 60000,
                    paymentNotes: ''
                  })
                }}
                className="btn-secondary"
              >
                Cancelar
              </button>
              <button
                onClick={handleCreateUser}
                className="btn-primary"
              >
                Crear Usuario
              </button>
            </div>
          </div>
        </>
      )}

      {/* Renewal Modal */}
      {showRenewalModal && (
        <>
          <div 
            className="fixed inset-0 bg-white/70 backdrop-blur-[2px] z-[70]"
            onClick={() => setShowRenewalModal(false)}
          />
          <div className="fixed inset-0 sm:inset-y-4 sm:right-4 sm:left-auto w-full sm:max-w-2xl bg-white sm:rounded-2xl z-[70] flex flex-col overflow-hidden animate-slide-in-right shadow-[0_10px_40px_-12px_rgba(17,24,39,0.18)] ring-1 ring-black/5 p-6 overflow-y-auto">
            <h3 className="text-xl font-bold text-text-primary mb-6">
              Renovar Membresía
            </h3>
            
            <div className="space-y-4">
              {/* Membership Info */}
              <div className="border-b border-border-default pb-4">
                <h4 className="font-semibold text-text-primary mb-3">Renovación de Membresía</h4>
                
                {/* Show current membership type as read-only */}
                <div className="mb-4 p-3 bg-bg-surface rounded-lg border border-border-default">
                  <p className="text-sm text-text-secondary">Tipo de Membresía</p>
                  <p className="text-lg font-semibold text-text-primary capitalize">{renewalFormData.membershipType}</p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="form-label">Fecha de Inicio *</label>
                    <input
                      type="date"
                      className="form-input"
                      value={renewalFormData.startDate}
                      onChange={(e) => {
                        const startDate = new Date(e.target.value)
                        const endDate = new Date(startDate)
                        endDate.setMonth(endDate.getMonth() + 1)
                        setRenewalFormData({
                          ...renewalFormData, 
                          startDate: e.target.value,
                          endDate: endDate.toISOString().split('T')[0]
                        })
                      }}
                    />
                  </div>
                  <div>
                    <label className="form-label">Fecha de Fin *</label>
                    <input
                      type="date"
                      className="form-input"
                      value={renewalFormData.endDate}
                      onChange={(e) => setRenewalFormData({...renewalFormData, endDate: e.target.value})}
                    />
                    <p className="text-xs text-text-tertiary mt-1">
                      Por defecto: 1 mes desde inicio
                    </p>
                  </div>
                </div>
              </div>

              {/* Payment Info */}
              <div className="border-b border-border-default pb-4">
                <h4 className="font-semibold text-text-primary mb-3">Información de Pago</h4>
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="form-label">Método de Pago *</label>
                      <select
                        className="form-input"
                        value={renewalFormData.paymentMethod}
                        onChange={(e) => handleRenewalFormChange('paymentMethod', e.target.value)}
                      >
                        <option value="efectivo">Efectivo</option>
                        <option value="tarjeta">Tarjeta</option>
                        <option value="transferencia">Transferencia</option>
                        <option value="mercadopago">MercadoPago</option>
                        <option value="debito_automatico">Débito Automático</option>
                      </select>
                    </div>
                    <div>
                      <label className="form-label">Monto *</label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-text-tertiary">$</span>
                        <input
                          type="number"
                          className="form-input pl-7"
                          value={renewalFormData.paymentAmount}
                          onChange={(e) => setRenewalFormData({...renewalFormData, paymentAmount: e.target.value})}
                          placeholder="0"
                          step="1"
                        />
                      </div>
                      <p className="text-xs text-text-tertiary mt-1">
                        Precio sugerido. Editar para casos especiales.
                      </p>
                    </div>
                  </div>
                  <div>
                    <label className="form-label">Notas de Pago</label>
                    <textarea
                      className="form-input"
                      rows="2"
                      value={renewalFormData.paymentNotes}
                      onChange={(e) => setRenewalFormData({...renewalFormData, paymentNotes: e.target.value})}
                      placeholder="Información adicional sobre el pago..."
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end space-x-3">
              <button
                onClick={() => {
                  setShowRenewalModal(false)
                  setRenewalFormData({
                    membershipType: 'Socio',
                    startDate: new Date().toISOString().split('T')[0],
                    endDate: '',
                    paymentMethod: 'efectivo',
                    paymentAmount: 55000,
                    paymentNotes: ''
                  })
                }}
                className="btn-secondary"
              >
                Cancelar
              </button>
              <button
                onClick={handleRenewMembership}
                className="btn-primary"
              >
                Renovar Membresía
              </button>
            </div>
          </div>
        </>
      )}

      {/* Change Membership Modal */}
      <Modal
        isOpen={showChangeMembershipModal}
        onClose={() => {
          setShowChangeMembershipModal(false)
          setChangeMembershipFormData({
            membershipType: '',
            startDate: '',
            endDate: '',
            status: 'active',
            paymentMethod: 'efectivo',
            paymentAmount: '',
            paymentNotes: ''
          })
        }}
        title="Cambiar Membresía"
        subtitle={selectedUser ? `${selectedUser.firstName} ${selectedUser.lastName}` : ''}
        size="lg"
        footer={
          <div className="flex justify-end gap-3">
            <button
              onClick={() => {
                setShowChangeMembershipModal(false)
                setChangeMembershipFormData({
                  membershipType: '',
                  startDate: '',
                  endDate: '',
                  status: 'active',
                  paymentMethod: 'efectivo',
                  paymentAmount: '',
                  paymentNotes: ''
                })
              }}
              className="btn-secondary"
            >
              Cancelar
            </button>
            <button
              onClick={handleChangeMembership}
              className="btn-primary"
            >
              Guardar Cambios
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Current User Info */}
          <div className="bg-bg-surface rounded-lg p-3 border border-border-default">
            <p className="text-sm text-text-secondary">
              Membresía actual: <span className="font-semibold text-text-primary capitalize">{selectedUser?.membershipType}</span>
            </p>
            <p className="text-sm text-text-secondary mt-1">
              Vence: <span className="font-semibold text-text-primary">
                {formatDateSafe(selectedUser?.membershipEndDate)}
              </span>
            </p>
          </div>

          {/* Membership & Payment Section */}
          <div className="border-b border-border-default pb-4">
            <h4 className="font-semibold text-text-primary mb-3">Membresía y Pago</h4>
            
            <div className="space-y-3">
              <div>
                <label className="form-label">Tipo de Membresía *</label>
                <select
                  className="form-select"
                  value={changeMembershipFormData.membershipType}
                  onChange={(e) => handleChangeMembershipFormChange('membershipType', e.target.value)}
                >
                  <option value="">Seleccionar tipo</option>
                  {membershipPlans.map(plan => (
                    <option key={plan.id} value={plan.name}>
                      {plan.name} ({plan.durationMonths} {plan.durationMonths === 1 ? 'mes' : 'meses'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="form-label">Fecha de Inicio *</label>
                  <input
                    type="date"
                    className="form-input"
                    value={changeMembershipFormData.startDate}
                    onChange={(e) => {
                      const startDate = new Date(e.target.value)
                      const endDate = new Date(startDate)
                      endDate.setMonth(endDate.getMonth() + 1)
                      setChangeMembershipFormData({
                        ...changeMembershipFormData,
                        startDate: e.target.value,
                        endDate: endDate.toISOString().split('T')[0]
                      })
                    }}
                  />
                </div>
                <div>
                  <label className="form-label">Fecha de Fin *</label>
                  <input
                    type="date"
                    className="form-input"
                    value={changeMembershipFormData.endDate}
                    onChange={(e) => setChangeMembershipFormData({...changeMembershipFormData, endDate: e.target.value})}
                  />
                </div>
              </div>

              <div>
                <label className="form-label">Estado de Membresía *</label>
                <select
                  className="form-select"
                  value={changeMembershipFormData.status}
                  onChange={(e) => setChangeMembershipFormData({...changeMembershipFormData, status: e.target.value})}
                >
                  <option value="active">Activo</option>
                  <option value="expired">Vencido</option>
                  <option value="cancelled">Cancelado</option>
                </select>
              </div>

              {/* Payment Section */}
              <div className="mt-4 pt-4 border-t border-border-default">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="form-label">Método de Pago *</label>
                    <select
                      className="form-select"
                      value={changeMembershipFormData.paymentMethod}
                      onChange={(e) => handleChangeMembershipFormChange('paymentMethod', e.target.value)}
                    >
                      <option value="efectivo">Efectivo</option>
                      <option value="tarjeta">Tarjeta</option>
                      <option value="transferencia">Transferencia</option>
                      <option value="mercadopago">MercadoPago</option>
                      <option value="debito_automatico">Débito Automático</option>
                    </select>
                  </div>
                  <div>
                    <label className="form-label">Monto *</label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-text-tertiary">$</span>
                      <input
                        type="number"
                        className="form-input pl-7"
                        value={changeMembershipFormData.paymentAmount}
                        onChange={(e) => setChangeMembershipFormData({...changeMembershipFormData, paymentAmount: e.target.value})}
                        placeholder="0"
                        step="1"
                      />
                    </div>
                  </div>
                </div>
                <div className="mt-3">
                  <label className="form-label">Notas de Pago</label>
                  <textarea
                    className="form-textarea"
                    rows="2"
                    value={changeMembershipFormData.paymentNotes}
                    onChange={(e) => setChangeMembershipFormData({...changeMembershipFormData, paymentNotes: e.target.value})}
                    placeholder="Información adicional sobre el pago..."
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Warning Note */}
          <div className="bg-warning/10 border border-warning/20 rounded-lg p-4">
            <div className="flex items-start gap-2">
              <svg className="h-5 w-5 text-warning shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <div>
                <p className="text-sm font-medium text-warning">Nota Importante</p>
                <p className="text-xs text-text-secondary mt-1">
                  Esta acción modificará la membresía actual del usuario. Si necesitas crear una renovación con historial de pago, usa el botón "Renovar Membresía".
                </p>
              </div>
            </div>
          </div>
        </div>
      </Modal>

      <Toaster position="top-right" toastOptions={toastOptions} />
    </div>
  )
}

export default Users

