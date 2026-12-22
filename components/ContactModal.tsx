import React, { useState, useEffect, useMemo } from 'react';
import { LogisticsContact, AppUser } from '../types';

interface ContactModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (contact: LogisticsContact) => void;
  onSubmitRequest?: (requestData: Omit<LogisticsContact, 'id'>) => Promise<void> | void;
  initialData?: LogisticsContact | null;
  darkMode?: boolean;
  user?: AppUser | null;
  localities?: string[];
  onAddLocality?: (name: string) => Promise<{ name: string; status: 'added' | 'exists' } | string | void>;
}

const normalizeKey = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const ContactModal: React.FC<ContactModalProps> = ({ 
  isOpen, 
  onClose, 
  onSave, 
  onSubmitRequest,
  initialData, 
  darkMode,
  user,
  localities = [],
  onAddLocality
}) => {
  const isDriver = user?.role === 'driver';
  const isAdmin = user?.role === 'admin';

  const [formData, setFormData] = useState<Partial<LogisticsContact>>({
    client: '',
    subClient: '',
    contactName: '',
    phone: '',
    altContactName: '',
    altPhone: '',
    city: '',
    address: '',
    unloadingHours: '',
    notes: ''
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newLocality, setNewLocality] = useState('');
  const [localAdded, setLocalAdded] = useState<string[]>([]);
  const [isAddingLocality, setIsAddingLocality] = useState(false);
  const [localityFeedback, setLocalityFeedback] = useState<{
    type: 'added' | 'exists' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (initialData) {
      setFormData(initialData);
    } else {
      setFormData({
        client: '',
        subClient: '',
        contactName: '',
        phone: '',
        altContactName: '',
        altPhone: '',
        city: '',
        address: '',
        unloadingHours: '',
        notes: ''
      });
    }
    setNewLocality('');
    setLocalAdded([]);
    setLocalityFeedback(null);
  }, [initialData, isOpen]);

  useEffect(() => {
    if (!localityFeedback) return;
    const timer = setTimeout(() => setLocalityFeedback(null), 3500);
    return () => clearTimeout(timer);
  }, [localityFeedback]);

  const dropdownOptions = useMemo(() => {
    const byKey = new Map<string, string>();
    const addOpt = (raw?: string) => {
      const cleaned = (raw || '').trim();
      if (!cleaned) return;
      const key = normalizeKey(cleaned);
      if (!byKey.has(key)) {
        byKey.set(key, cleaned);
      }
    };
    localities.forEach(addOpt);
    localAdded.forEach(addOpt);
    addOpt(formData.city);
    return Array.from(byKey.values()).sort((a, b) =>
      a.localeCompare(b, 'es', { sensitivity: 'base' })
    );
  }, [localities, localAdded, formData.city]);

  const handleAddManualLocality = async () => {
    const cleaned = newLocality.trim().slice(0, 100);
    if (!cleaned) {
      setLocalityFeedback({
        type: 'error',
        message: 'Escribí el nombre de una localidad para agregar.'
      });
      return;
    }

    setIsAddingLocality(true);
    try {
      const existing = dropdownOptions.find(opt => normalizeKey(opt) === normalizeKey(cleaned));
      if (existing && !onAddLocality) {
        setFormData(prev => ({ ...prev, city: existing }));
        setNewLocality('');
        setLocalityFeedback({
          type: 'exists',
          message: `"${existing}" ya estaba en la lista y quedó seleccionada.`
        });
        return;
      }

      if (onAddLocality) {
        const result = await onAddLocality(cleaned);
        if (typeof result === 'object' && result !== null && 'name' in result) {
          setFormData(prev => ({ ...prev, city: result.name }));
          setLocalAdded(prev => (prev.includes(result.name) ? prev : [...prev, result.name]));
          setNewLocality('');
          setLocalityFeedback(
            result.status === 'exists'
              ? { type: 'exists', message: `"${result.name}" ya existía en la lista y quedó seleccionada.` }
              : { type: 'added', message: `"${result.name}" agregada a la lista y seleccionada.` }
          );
        } else {
          const finalName = typeof result === 'string' && result.trim() ? result.trim() : cleaned;
          setFormData(prev => ({ ...prev, city: finalName }));
          setLocalAdded(prev => (prev.includes(finalName) ? prev : [...prev, finalName]));
          setNewLocality('');
          setLocalityFeedback({
            type: 'added',
            message: `"${finalName}" agregada a la lista y seleccionada.`
          });
        }
      } else {
        setLocalAdded(prev => [...prev, cleaned]);
        setFormData(prev => ({ ...prev, city: cleaned }));
        setNewLocality('');
        setLocalityFeedback({
          type: 'added',
          message: `"${cleaned}" agregada a la lista y seleccionada.`
        });
      }
    } catch {
      setLocalityFeedback({
        type: 'error',
        message: 'No se pudo agregar la localidad. Intenta nuevamente.'
      });
    } finally {
      setIsAddingLocality(false);
    }
  };

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      if (isDriver && onSubmitRequest) {
        // Driver creates a proposal request
        await onSubmitRequest({
          client: formData.client || '',
          subClient: formData.subClient || '',
          contactName: formData.contactName || '',
          phone: formData.phone || '',
          altContactName: formData.altContactName || '',
          altPhone: formData.altPhone || '',
          city: formData.city || '',
          address: formData.address || '',
          unloadingHours: formData.unloadingHours || '',
          notes: formData.notes || ''
        });
      } else {
        // Admin or direct save
        const finalData = {
          ...formData,
          client: formData.client || '',
          subClient: formData.subClient || '',
          contactName: formData.contactName || '',
          phone: formData.phone || '',
          altContactName: formData.altContactName || '',
          altPhone: formData.altPhone || '',
          city: formData.city || '',
          address: formData.address || '',
          unloadingHours: formData.unloadingHours || '',
          notes: formData.notes || '',
          id: initialData?.id || Math.random().toString(36).substr(2, 9),
          lastContacted: initialData?.lastContacted || new Date().toISOString().split('T')[0]
        } as LogisticsContact;
        await onSave(finalData);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className={`rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden border transition-all ${darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
        
        {/* Modal Header */}
        <div className={`px-6 py-4 border-b flex justify-between items-center ${darkMode ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50 border-slate-100'}`}>
          <div className="flex items-center gap-3">
            <span className="text-xl">
              {isDriver ? '🚚' : initialData ? '✏️' : '🏢'}
            </span>
            <div>
              <h2 className={`text-base font-bold ${darkMode ? 'text-white' : 'text-slate-800'}`}>
                {isDriver 
                  ? 'Solicitar Nuevo Punto Operativo' 
                  : initialData 
                    ? 'Editar Contacto Operativo' 
                    : 'Registrar Nuevo Contacto Operativo'
                }
              </h2>
              <p className={`text-xs ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                {isDriver ? 'Petición sujeta a validación por el Administrador' : 'Directorio Corporativo Calico'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className={`text-lg p-1 rounded-lg transition-colors ${darkMode ? 'text-slate-500 hover:text-white' : 'text-slate-400 hover:text-slate-800'}`}>
            &times;
          </button>
        </div>

        {/* Notice for Driver */}
        {isDriver && (
          <div className="bg-amber-500/15 border-b border-amber-500/30 px-6 py-3 flex items-start gap-3 text-amber-300 text-xs">
            <span className="text-base shrink-0">ℹ️</span>
            <p className="leading-relaxed">
              <strong>Atención Chofer:</strong> Al guardar este contacto, se generará una <strong>petición pendiente</strong> en la pantalla del Administrador. Una vez que sea aprobada por administración, quedará visible en el directorio oficial.
            </p>
          </div>
        )}
        
        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={`block text-[10px] font-bold uppercase tracking-widest mb-1.5 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                Empresa / Cliente
              </label>
              <input
                type="text"
                className={`w-full border rounded-xl px-4 py-2.5 outline-none transition-all text-sm font-medium ${darkMode ? 'bg-slate-950 border-slate-800 text-slate-200 focus:border-emerald-500/50' : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-emerald-300'}`}
                value={formData.client ?? ''}
                onChange={(e) => setFormData({ ...formData, client: e.target.value })}
                placeholder="Ej. Arcor, Distribuidora Norte"
              />
            </div>
            <div>
              <label className={`block text-[10px] font-bold uppercase tracking-widest mb-1.5 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                Sucursal / Nombre Local
              </label>
              <input
                type="text"
                className={`w-full border rounded-xl px-4 py-2.5 outline-none transition-all text-sm font-medium ${darkMode ? 'bg-slate-950 border-slate-800 text-slate-200 focus:border-emerald-500/50' : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-emerald-300'}`}
                value={formData.subClient ?? ''}
                onChange={(e) => setFormData({ ...formData, subClient: e.target.value })}
                placeholder="Ej. Centro de Distribución Banda del Río Salí"
              />
            </div>
            
            <div>
              <label className={`block text-[10px] font-bold uppercase tracking-widest mb-1.5 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                Persona de Contacto / Encargado
              </label>
              <input
                type="text"
                className={`w-full border rounded-xl px-4 py-2.5 outline-none transition-all text-sm font-medium ${darkMode ? 'bg-slate-950 border-slate-800 text-slate-200 focus:border-emerald-500/50' : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-emerald-300'}`}
                value={formData.contactName ?? ''}
                onChange={(e) => setFormData({ ...formData, contactName: e.target.value })}
                placeholder="Ej. Ing. Carlos Pérez"
              />
            </div>
            <div>
              <label className={`block text-[10px] font-bold uppercase tracking-widest mb-1.5 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                Teléfono de Contacto
              </label>
              <input
                type="tel"
                className={`w-full border rounded-xl px-4 py-2.5 outline-none transition-all text-sm font-medium ${darkMode ? 'bg-slate-950 border-slate-800 text-slate-200 focus:border-emerald-500/50' : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-emerald-300'}`}
                value={formData.phone ?? ''}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                placeholder="Ej. 381 456-7890"
              />
            </div>

            <div className={`md:col-span-2 rounded-xl border p-3.5 space-y-3 ${darkMode ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50/80 border-slate-200'}`}>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="contact-city-select"
                  className={`block text-[10px] font-bold uppercase tracking-widest ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}
                >
                  Ciudad / Localidad
                </label>
                <span className={`text-[11px] font-medium ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                  {dropdownOptions.length} {dropdownOptions.length === 1 ? 'disponible' : 'disponibles'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <span className={`block text-[11px] font-semibold mb-1 ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                    Elegir de la lista
                  </span>
                  <select
                    id="contact-city-select"
                    className={`w-full border rounded-xl px-3.5 py-2.5 outline-none transition-all text-sm font-medium ${darkMode ? 'bg-slate-900 border-slate-700 text-slate-100 focus:border-emerald-500/60' : 'bg-white border-slate-300 text-slate-800 focus:border-emerald-500'}`}
                    value={formData.city ?? ''}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  >
                    <option value="">— Seleccionar localidad —</option>
                    {dropdownOptions.map(city => (
                      <option key={city} value={city}>{city}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="contact-new-locality"
                    className={`block text-[11px] font-semibold mb-1 ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}
                  >
                    Cargar nueva localidad
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="contact-new-locality"
                      type="text"
                      maxLength={100}
                      className={`flex-1 min-w-0 border rounded-xl px-3.5 py-2.5 outline-none transition-all text-sm font-medium ${darkMode ? 'bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60' : 'bg-white border-slate-300 text-slate-800 placeholder:text-slate-400 focus:border-emerald-500'}`}
                      value={newLocality}
                      onChange={(e) => setNewLocality(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddManualLocality();
                        }
                      }}
                      placeholder="Ej. Concepción, Yerba Buena..."
                    />
                    <button
                      type="button"
                      onClick={handleAddManualLocality}
                      disabled={isAddingLocality || !newLocality.trim()}
                      className={`px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed ${
                        darkMode
                          ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                          : 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm'
                      }`}
                    >
                      <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12h14" />
                        <path d="M12 5v14" />
                      </svg>
                      <span>{isAddingLocality ? 'Agregando...' : 'Agregar'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {localityFeedback ? (
                <p className={`text-xs font-medium ${
                  localityFeedback.type === 'added'
                    ? (darkMode ? 'text-emerald-400' : 'text-emerald-700')
                    : localityFeedback.type === 'exists'
                      ? (darkMode ? 'text-amber-300' : 'text-amber-700')
                      : (darkMode ? 'text-rose-400' : 'text-rose-600')
                }`}>
                  {localityFeedback.message}
                </p>
              ) : (
                <p className={`text-[11px] ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                  Si no encontrás la ciudad en la lista, escribila y presioná &ldquo;Agregar&rdquo; para guardarla y seleccionarla automáticamente.
                </p>
              )}
            </div>

            <div>
              <label className={`block text-[10px] font-bold uppercase tracking-widest mb-1.5 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                Horarios de Descarga / Atención
              </label>
              <input
                type="text"
                className={`w-full border rounded-xl px-4 py-2.5 outline-none transition-all text-sm font-medium ${darkMode ? 'bg-slate-950 border-slate-800 text-slate-200 focus:border-emerald-500/50' : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-emerald-300'}`}
                value={formData.unloadingHours ?? ''}
                onChange={(e) => setFormData({ ...formData, unloadingHours: e.target.value })}
                placeholder="Ej. Lun a Vie 07:00 a 15:00 hs"
              />
            </div>

            <div>
              <label className={`block text-[10px] font-bold uppercase tracking-widest mb-1.5 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                Dirección Exacta (para Google Maps GPS)
              </label>
              <input
                type="text"
                className={`w-full border rounded-xl px-4 py-2.5 outline-none transition-all text-sm font-medium ${darkMode ? 'bg-slate-950 border-slate-800 text-slate-200 focus:border-emerald-500/50' : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-emerald-300'}`}
                value={formData.address ?? ''}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                placeholder="Ej. Av. Siria 1250, San Miguel de Tucumán"
              />
            </div>
          </div>

          <div>
            <label className={`block text-[10px] font-bold uppercase tracking-widest mb-1.5 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              Observaciones / Datos para el Chofer (acceso, portón, tipo de camión)
            </label>
            <textarea
              className={`w-full border rounded-xl px-4 py-2.5 outline-none transition-all text-sm font-medium resize-none ${darkMode ? 'bg-slate-950 border-slate-800 text-slate-200 focus:border-emerald-500/50' : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-emerald-300'}`}
              rows={2}
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Ej. Ingreso por portón lateral sobre calle lateral. Exigen casco y calzado de seguridad."
            />
          </div>

          <div className={`pt-4 flex justify-end gap-3 border-t ${darkMode ? 'border-slate-800' : 'border-slate-100'}`}>
            <button 
              type="button" 
              onClick={onClose} 
              disabled={isSubmitting}
              className={`px-5 py-2.5 font-bold transition-all text-xs rounded-xl ${darkMode ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-800'}`}
            >
              Cancelar
            </button>
            <button 
              type="submit" 
              disabled={isSubmitting}
              className={`px-7 py-2.5 rounded-xl font-black uppercase tracking-wider text-xs transition-all shadow-md flex items-center gap-2 ${
                isDriver 
                  ? 'bg-amber-500 text-slate-950 hover:bg-amber-400 shadow-amber-500/20' 
                  : 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-emerald-600/30'
              }`}
            >
              <span>{isDriver ? '📤' : '💾'}</span>
              <span>
                {isSubmitting 
                  ? 'Guardando...' 
                  : isDriver 
                    ? 'Enviar a Aprobación' 
                    : initialData 
                      ? 'Actualizar Contacto' 
                      : 'Guardar en Directorio'
                }
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ContactModal;
