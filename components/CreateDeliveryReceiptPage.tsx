import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, 
  Save, 
  Trash2, 
  Plus, 
  FileText, 
  User, 
  Building2, 
  Tag, 
  Briefcase, 
  Calendar, 
  Settings, 
  Check, 
  ChevronDown, 
  AlertCircle, 
  Eye, 
  Info, 
  Fingerprint, 
  Printer, 
  CheckCircle2, 
  PenTool, 
  Sparkles, 
  X,
  FileCheck,
  ListPlus,
  Compass
} from 'lucide-react';
import { useNotification } from './NotificationProvider';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

// Local storage key
const STORAGE_KEY = 'aralinks_delivery_receipts';

interface DRHardwareItem {
  id: string;
  qty: number;
  unit: string;
  description: string;
  specifications: string;
  remarks: string;
}

interface DRServiceItem {
  id: string;
  qty: number;
  unit: string;
  serviceDetails: string;
}

interface DRSignatory {
  name: string;
  date: string;
  signatureImage?: string; // Data URL
  type: 'drawn' | 'typed' | 'pending';
}

interface DeliveryReceiptData {
  id: string; // DR number
  date: string;
  deliveredTo: string;
  clientCode: string;
  address: string;
  agent: string;
  contactPerson: string;
  contactNo: string;
  project: string;
  moa: string;
  status: 'Ready for delivery' | 'In Transit' | 'Delivered';
  inTransitDate?: string;
  deliveredDate?: string;
  hardwareItems: DRHardwareItem[];
  serviceItems: DRServiceItem[];
  signatoryPrepared: DRSignatory;
  signatoryApproved: DRSignatory;
  signatoryDelivered: DRSignatory;
  signatoryCheckedReceived: DRSignatory;
  remarks?: string;
}

// Prefilled seed pools
const MOCK_SCHOOLS = [
  { name: 'ST. LOUIS SCHOOL (CENTER), INC.', customer_code: 'C00000231(GS)', location: 'ASSUMPTION ROAD, 2600 BAGUIO CITY, BEN', sales_team: 'Team Gina', moa: 'S.Y. 2023 TO S.Y. 2024 TO S.Y. 2025-26' },
  { name: 'Ateneo de Manila University', customer_code: 'ATC-2201_ADMU', location: 'Katipunan Ave, Quezon City', sales_team: 'John Doe', moa: 'S.Y. 2025 TO S.Y. 2026-27' },
  { name: 'De La Salle University', customer_code: 'DLC-3401_DLSU', location: 'Taft Ave, Manila', sales_team: 'Jane Smith', moa: 'S.Y. 2024 TO S.Y. 2025-26' },
  { name: 'University of Santo Tomas', customer_code: 'UST-5109_UST', location: 'España Blvd, Sampaloc, Manila', sales_team: 'Robert Johnson', moa: 'S.Y. 2024 TO S.Y. 2026-27' },
  { name: 'Far Eastern University', customer_code: 'FEU-4202_FEU', location: 'Nicanor Reyes St, Sampaloc, Manila', sales_team: 'John Doe', moa: 'S.Y. 2025-2026' },
  { name: 'Mapua University', customer_code: 'MAP-1105_MAP', location: 'Muralla St, Intramuros, Manila', sales_team: 'Michael Garibaldi', moa: 'S.Y. 2026-2027' }
];

const MOCK_HARDWARE_CATALOG = [
  { code: 'INVD0000336', name: 'LAPTOP-Acer A15-51M-56E2 Steel Gray', spec: 'NXKS7SP00141509F333400', unit: 'unit' },
  { code: 'EQ-CHG-ACER', name: 'ACER LAPTOP CHARGER (THIN PIN)', spec: 'Standard 45W 4.0mm Pin', unit: 'pcs' },
  { code: 'EQ-TAB-A10', name: 'Aralinks Tablet Book Lite', spec: 'A10 Pro 10.4" Quadcore 4G/128G', unit: 'pcs' },
  { code: 'EQ-SIB-H75', name: 'Aralinks Smart Interactive Board 75"', spec: 'UHD 4K Quad Pen Dual OS Win11', unit: 'pcs' },
  { code: 'EQ-VR-G02', name: 'Aralinks VR Headset G2', spec: 'OpticX Virtual Reality Box with Controllers', unit: 'pcs' }
];

interface CreateDeliveryReceiptPageProps {
  isDarkMode?: boolean;
}

export const CreateDeliveryReceiptPage: React.FC<CreateDeliveryReceiptPageProps> = ({ isDarkMode = false }) => {
  const { drId } = useParams<{ drId?: string }>();
  const navigate = useNavigate();
  const { showSuccess, showError, showInfo } = useNotification();

  const isEditMode = !!drId;

  // Form Fields
  const [drNo, setDrNo] = useState('');
  const [dateOfAcceptance, setDateOfAcceptance] = useState('');
  const [deliveredTo, setDeliveredTo] = useState('');
  const [clientCode, setClientCode] = useState('');
  const [address, setAddress] = useState('');
  const [agent, setAgent] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [contactNo, setContactNo] = useState('');
  const [project, setProject] = useState('');
  const [moa, setMoa] = useState('');
  const [status, setStatus] = useState<DeliveryReceiptData['status']>('Ready for delivery');
  const [inTransitDate, setInTransitDate] = useState('');
  const [deliveredDate, setDeliveredDate] = useState('');
  const [remarks, setRemarks] = useState('');

  // Items Tables states
  const [hardwareItems, setHardwareItems] = useState<DRHardwareItem[]>([]);
  const [serviceItems, setServiceItems] = useState<DRServiceItem[]>([]);

  // Signatories
  const [signatoryPrepared, setSignatoryPrepared] = useState<DRSignatory>({ name: 'Sarah Connor', date: '', type: 'typed' });
  const [signatoryApproved, setSignatoryApproved] = useState<DRSignatory>({ name: 'Jerald Dela Cruz', date: '', type: 'typed' });
  const [signatoryDelivered, setSignatoryDelivered] = useState<DRSignatory>({ name: 'John Robert Pagala', date: '', type: 'typed' });
  const [signatoryCheckedReceived, setSignatoryCheckedReceived] = useState<DRSignatory>({ name: '', date: '', type: 'pending' });

  // Autocomplete UI controllers
  const [schoolSearchQuery, setSchoolSearchQuery] = useState('');
  const [isSchoolDropdownOpen, setIsSchoolDropdownOpen] = useState(false);
  const [hardwareSearchQueries, setHardwareSearchQueries] = useState<{ [rowId: string]: string }>({});
  const [hardwareDropdownOpens, setHardwareDropdownOpens] = useState<{ [rowId: string]: boolean }>({});

  // Signatory Scribbling Overlay state
  const [drawingSignatoryKey, setDrawingSignatoryKey] = useState<'prepared' | 'approved' | 'delivered' | 'checkedReceived' | null>(null);
  const [isSignModalOpen, setIsSignModalOpen] = useState(false);
  const [typedSignName, setTypedSignName] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isScribbling, setIsScribbling] = useState(false);

  // Print Mode State
  const [isPrintPreviewActive, setIsPrintPreviewActive] = useState(false);

  // Bundle and equipment list states for dynamic bundle loading
  const [equipmentList, setEquipmentList] = useState<any[]>([]);
  const [inventoryItems, setInventoryItems] = useState<any[]>([]);
  const [schoolsList, setSchoolsList] = useState<any[]>([]);
  const [availableBundles, setAvailableBundles] = useState<string[]>([]);
  const [isLoadingBundles, setIsLoadingBundles] = useState(false);
  const [isBundleDropdownOpen, setIsBundleDropdownOpen] = useState(false);
  const [selectedBundleDropdown, setSelectedBundleDropdown] = useState('');
  const [pendingBundle, setPendingBundle] = useState<string | null>(null);
  const [bundleQuantity, setBundleQuantity] = useState('1');
  const bundleDropdownRef = useRef<HTMLDivElement>(null);

  // Initialize Dates and DR info
  useEffect(() => {
    const today = new Date().toISOString().substring(0, 10);
    setDateOfAcceptance(today);
    setSignatoryPrepared(prev => ({ ...prev, date: today }));
    setSignatoryApproved(prev => ({ ...prev, date: today }));
    setSignatoryDelivered(prev => ({ ...prev, date: today }));
    setSignatoryCheckedReceived(prev => ({ ...prev, date: today }));

    // Generate random DR No in Create Mode
    if (!isEditMode) {
      const randNo = Math.floor(10000 + Math.random() * 90000);
      const randYearPart = today.substring(2, 4) + today.substring(5, 7);
      setDrNo(`00${randYearPart}-${randNo}`);
    }
  }, [isEditMode]);

  // Load existing DR record if edit mode
  useEffect(() => {
    const loadReceipt = async () => {
      if (isEditMode && drId) {
        // Try from Supabase first
        if (isSupabaseConfigured) {
          try {
            const { data: drMain, error: drError } = await supabase
              .from('delivery_receipts')
              .select('*')
              .eq('dr_no', drId)
              .single();

            if (drMain && !drError) {
              setDrNo(drMain.dr_no);
              setDateOfAcceptance(drMain.date_accepted || '');
              setDeliveredTo(drMain.delivered_to || '');
              setSchoolSearchQuery(drMain.delivered_to || '');
              setClientCode(drMain.client_code || '');
              setAddress(drMain.address || '');
              setAgent(drMain.agent || '');
              setContactPerson(drMain.contact_person || '');
              setContactNo(drMain.contact_no || '');
              setProject(drMain.project || '');
              setMoa(drMain.moa || '');
              setStatus(drMain.status || 'Ready for delivery');
              setInTransitDate(drMain.in_transit_date ? drMain.in_transit_date.substring(0, 10) : '');
              setDeliveredDate(drMain.delivered_date ? drMain.delivered_date.substring(0, 10) : '');
              setRemarks(drMain.remarks || '');

              // Fetch details concurrently
              const [hwItemsRes, srvItemsRes, sigsRes] = await Promise.all([
                supabase.from('dr_hardware_items').select('*').eq('dr_no', drId),
                supabase.from('dr_service_items').select('*').eq('dr_no', drId),
                supabase.from('dr_signatories').select('*').eq('dr_no', drId)
              ]);

              if (hwItemsRes.data && hwItemsRes.data.length > 0) {
                setHardwareItems(hwItemsRes.data.map((item: any) => ({
                  id: item.id,
                  qty: item.qty,
                  unit: item.unit || 'pcs',
                  description: item.description,
                  specifications: item.specifications || '',
                  remarks: item.remarks || '',
                  item_code: item.item_code
                })));
              } else {
                setHardwareItems([]);
              }

              if (srvItemsRes.data && srvItemsRes.data.length > 0) {
                setServiceItems(srvItemsRes.data.map((item: any) => ({
                  id: item.id,
                  qty: item.qty,
                  unit: item.unit || 'session',
                  serviceDetails: item.service_details
                })));
              } else {
                setServiceItems([]);
              }

              if (sigsRes.data) {
                const prepared = sigsRes.data.find((s: any) => s.role === 'Prepared By');
                if (prepared) setSignatoryPrepared({ name: prepared.name, date: prepared.date_signed ? prepared.date_signed.substring(0, 10) : '', signatureImage: prepared.signature_image || '', type: prepared.type as any });
                
                const approved = sigsRes.data.find((s: any) => s.role === 'Approved By');
                if (approved) setSignatoryApproved({ name: approved.name, date: approved.date_signed ? approved.date_signed.substring(0, 10) : '', signatureImage: approved.signature_image || '', type: approved.type as any });

                const delivered = sigsRes.data.find((s: any) => s.role === 'Delivered By');
                if (delivered) setSignatoryDelivered({ name: delivered.name, date: delivered.date_signed ? delivered.date_signed.substring(0, 10) : '', signatureImage: delivered.signature_image || '', type: delivered.type as any });

                const received = sigsRes.data.find((s: any) => s.role === 'Received By');
                if (received) setSignatoryCheckedReceived({ name: received.name, date: received.date_signed ? received.date_signed.substring(0, 10) : '', signatureImage: received.signature_image || '', type: received.type as any });
              }
              return; // Done loading from database successfully
            }
          } catch (err) {
            console.error('Error loading delivery receipt from supabase, falling back to localStorage:', err);
          }
        }

        // Local Fallback
        try {
          const localData = localStorage.getItem(STORAGE_KEY);
          if (localData) {
            const receipts: any[] = JSON.parse(localData);
            const found = receipts.find(r => r.id === drId || r.drNo === drId);
            if (found) {
              setDrNo(found.id || found.drNo);
              setDateOfAcceptance(found.date);
              setDeliveredTo(found.schoolName || found.deliveredTo || '');
              setSchoolSearchQuery(found.schoolName || found.deliveredTo || '');
              setClientCode(found.clientCode || '');
              setAddress(found.address || '');
              setAgent(found.agent || '');
              setContactPerson(found.contactPerson || '');
              setContactNo(found.contactNo || '');
              setProject(found.project || '');
              setMoa(found.moa || '');
              setStatus(found.status || 'Ready for delivery');
              setInTransitDate(found.inTransitDate || '');
              setDeliveredDate(found.deliveredDate || '');
              setRemarks(found.remarks || '');

              if (found.hardwareItems && found.hardwareItems.length > 0) {
                setHardwareItems(found.hardwareItems);
              } else if (found.items) {
                const convertedHardware = found.items.map((it: any, index: number) => ({
                  id: `hw-${index}-${Date.now()}`,
                  qty: it.qty,
                  unit: it.uom || 'pcs',
                  description: it.description,
                  specifications: it.serialNumber || '',
                  remarks: it.remarks || ''
                }));
                setHardwareItems(convertedHardware);
              } else {
                setHardwareItems([]);
              }

              if (found.serviceItems) {
                setServiceItems(found.serviceItems);
              } else {
                setServiceItems([]);
              }

              if (found.signatoryPrepared) setSignatoryPrepared(found.signatoryPrepared);
              if (found.signatoryApproved) setSignatoryApproved(found.signatoryApproved);
              if (found.signatoryDelivered) setSignatoryDelivered(found.signatoryDelivered);
              if (found.signatoryCheckedReceived) setSignatoryCheckedReceived(found.signatoryCheckedReceived);
            }
          }
        } catch (e) {
          console.error('Error loading delivery receipt edit details', e);
        }
      } else {
        setHardwareItems([]);
        setServiceItems([
          {
            id: `srv-default-1`,
            qty: 1,
            unit: 'service',
            serviceDetails: 'Standard Configuration, Enrollment, and Domain Deployment of Student Units'
          }
        ]);
      }
    };

    loadReceipt();
  }, [isEditMode, drId]);

  // Fetch equipment, actual inventory summary and schools list on mount
  useEffect(() => {
    const fetchEquipmentAndDbRecords = async () => {
      if (!isSupabaseConfigured) return;
      try {
        const { data, error } = await supabase
          .from('equipment')
          .select('item_code, description, is_serialized, uom, specifications, status')
          .is('archived_at', null)
          .order('description', { ascending: true });
        
        if (data) {
          const activeItems = (data as any[]).filter(item => {
            const s = (item.status || '').toUpperCase();
            return s === 'ACTIVE' || s === 'ENABLE' || s === 'AVAILABLE' || s === '';
          });
          setEquipmentList(activeItems);
        }

        // Fetch actual inventory summary and schools list concurrently
        const [invRes, schoolsRes] = await Promise.all([
          supabase.from('view_inventory_summary').select('*'),
          supabase.from('schools').select('name, customer_code, location, sales_team, is_buffer').order('name')
        ]);
        
        if (invRes && invRes.data) {
          setInventoryItems(invRes.data);
        }
        if (schoolsRes && schoolsRes.data) {
          setSchoolsList(schoolsRes.data);
        }
      } catch (err) {
        console.error('Error fetching database records:', err);
      }
    };
    fetchEquipmentAndDbRecords();
  }, []);

  // Fetch unique bundle names when project changes
  useEffect(() => {
    const fetchBundlesForProject = async () => {
      if (!project || !isSupabaseConfigured) {
        setAvailableBundles([]);
        return;
      }
      setIsLoadingBundles(true);
      try {
        const { data, error } = await supabase
          .from('bundle_items')
          .select('bundle, item_code')
          .eq('program', project)
          .is('archived_at', null);

        if (data) {
          const uniqueBundles = Array.from(new Set((data as any[]).map(item => String(item.bundle || ''))));
          setAvailableBundles(uniqueBundles.filter(Boolean).sort());
        }
      } catch (err) {
        console.error('Error fetching bundles for project:', err);
      } finally {
        setIsLoadingBundles(false);
      }
    };
    fetchBundlesForProject();
  }, [project]);

  // Click outside listener for bundle dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (bundleDropdownRef.current && !bundleDropdownRef.current.contains(event.target as Node)) {
        setIsBundleDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Handle school suggestion selections
  const handleSelectSchool = (school: any) => {
    setDeliveredTo(school.name);
    setSchoolSearchQuery(school.name);
    setClientCode(school.customer_code || school.customerCode || '');
    setAddress(school.location || '');
    setAgent(school.sales_team || '');
    if (school.moa) {
      setMoa(school.moa);
    }
    setIsSchoolDropdownOpen(false);
  };

  // Filtered Schools list
  const filteredSchools = useMemo(() => {
    const source = schoolsList.length > 0 ? schoolsList : MOCK_SCHOOLS;
    if (!schoolSearchQuery) return source;
    return source.filter(s => 
      (s.name || '').toLowerCase().includes(schoolSearchQuery.toLowerCase()) ||
      (s.customer_code || s.customerCode || '').toLowerCase().includes(schoolSearchQuery.toLowerCase())
    );
  }, [schoolSearchQuery, schoolsList]);

  const resolvedInventoryItems = useMemo(() => {
    if (inventoryItems && inventoryItems.length > 0) {
      return inventoryItems;
    }
    return MOCK_HARDWARE_CATALOG.map(item => ({
      item_code: item.code,
      item_name: item.name,
      total_quantity: 10,
      is_serialized: false
    }));
  }, [inventoryItems]);

  // Hardware items table management
  const addHardwareRow = () => {
    const newId = `hw-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    setHardwareItems([
      ...hardwareItems,
      {
        id: newId,
        qty: 1,
        unit: 'pcs',
        description: '',
        specifications: '',
        remarks: ''
      }
    ]);
  };

  const addAceBundle = (bundleType: 'classroom' | 'sib') => {
    const timestamp = Date.now();
    let newItems: DRHardwareItem[] = [];

    if (bundleType === 'classroom') {
      newItems = [
        {
          id: `hw-bundle-tablet-${timestamp}-1`,
          qty: 50,
          unit: 'pcs',
          description: 'Aralinks Tablet Book Lite',
          specifications: 'A10 Pro 10.4" Quadcore 4G/128G',
          remarks: 'ACE Program Tablet Classroom Package'
        },
        {
          id: `hw-bundle-sib-${timestamp}-2`,
          qty: 1,
          unit: 'pcs',
          description: 'Aralinks Smart Interactive Board 75"',
          specifications: 'UHD 4K Quad Pen Dual OS Win11',
          remarks: 'ACE Program Tablet Classroom Package'
        }
      ];
      showSuccess('ACE Classroom Bundle Added', 'Added 50 Tablet Books + 1 Smart Interactive Board to hardware list.');
    } else {
      newItems = [
        {
          id: `hw-bundle-sib-only-${timestamp}-1`,
          qty: 1,
          unit: 'pcs',
          description: 'Aralinks Smart Interactive Board 75"',
          specifications: 'UHD 4K Quad Pen Dual OS Win11',
          remarks: 'ACE Interactive Board Package'
        }
      ];
      showSuccess('ACE SIB Bundle Added', 'Added 1 Smart Interactive Board to hardware list.');
    }

    setHardwareItems(prev => [...prev, ...newItems]);
  };

  const handleApplyBundle = (bundleName: string) => {
    if (!bundleName) return;
    setPendingBundle(bundleName);
    setBundleQuantity('1');
  };

  const confirmApplyBundle = async () => {
    if (!project || !isSupabaseConfigured || !pendingBundle) return;

    const multiplier = parseInt(bundleQuantity) || 1;

    try {
      const { data, error } = await supabase
        .from('bundle_items')
        .select('*')
        .eq('program', project)
        .eq('bundle', pendingBundle)
        .is('archived_at', null);

      if (error) throw error;
      
      if (data && data.length > 0) {
        const nextItems = [...hardwareItems];
        
        (data as any[]).forEach(bundleItem => {
          // Align UOM and specifications using equipmentList
          const equip = equipmentList.find(e => e.item_code === bundleItem.item_code);
          const bundleItemUom = equip && equip.uom ? equip.uom : 'pcs';
          const spec = equip && equip.specifications ? equip.specifications : '';
          
          let addQtyValue = (bundleItem.quantity || bundleItem.qty || 1) * multiplier;
          
          // Special formula for Brass Fastener: 1-10 = 1, 11-20 = 2, etc.
          if (bundleItem.description?.toUpperCase().includes('BRASS FASTENER')) {
            addQtyValue = Math.max(1, Math.ceil(multiplier / 10));
          }
          
          nextItems.push({
            id: `hw-bundle-item-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
            qty: addQtyValue,
            unit: bundleItemUom,
            description: bundleItem.description || '',
            specifications: spec,
            remarks: `Bundle: ${pendingBundle}`
          });
        });
        
        setHardwareItems(nextItems);
        showSuccess('Bundle Applied', `Successfully added bundle "${pendingBundle}" (x${multiplier}) to hardware list.`);
      } else {
        showError('No Items Found', `Selected bundle "${pendingBundle}" does not have any items defined in the database.`);
      }
      setPendingBundle(null);
      setSelectedBundleDropdown('');
    } catch (err) {
      console.error('Error applying bundle:', err);
      showError('Error', 'Failed to load bundle items from database.');
    }
  };

  const removeHardwareRow = (id: string) => {
    setHardwareItems(hardwareItems.filter(item => item.id !== id));
  };

  const updateHardwareRow = (id: string, updates: Partial<DRHardwareItem>) => {
    setHardwareItems(
      hardwareItems.map(item => (item.id === id ? { ...item, ...updates } : item))
    );
  };

  // Services table management
  const addServiceRow = () => {
    const newId = `srv-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    setServiceItems([
      ...serviceItems,
      {
        id: newId,
        qty: 1,
        unit: 'job',
        serviceDetails: ''
      }
    ]);
  };

  const removeServiceRow = (id: string) => {
    setServiceItems(serviceItems.filter(item => item.id !== id));
  };

  const updateServiceRow = (id: string, updates: Partial<DRServiceItem>) => {
    setServiceItems(
      serviceItems.map(item => (item.id === id ? { ...item, ...updates } : item))
    );
  };

  // Handle Autocomplete hardware catalog trigger
  const handleSelectHardwareItem = (rowId: string, hItem: any) => {
    const code = hItem.item_code || hItem.code;
    const nameStr = hItem.item_name || hItem.name;
    const resolvedUnit = hItem.unit || 'pcs';
    const resolvedSpecifications = hItem.spec || '';

    updateHardwareRow(rowId, {
      description: nameStr,
      unit: resolvedUnit,
      specifications: resolvedSpecifications
    });
    
    // Clear searches
    setHardwareSearchQueries(prev => ({ ...prev, [rowId]: nameStr }));
    setHardwareDropdownOpens(prev => ({ ...prev, [rowId]: false }));
  };

  // Canvas drawing signatories controllers
  const openSignatureModal = (key: 'prepared' | 'approved' | 'delivered' | 'checkedReceived') => {
    setDrawingSignatoryKey(key);
    let currentSignatory: DRSignatory;
    if (key === 'prepared') currentSignatory = signatoryPrepared;
    else if (key === 'approved') currentSignatory = signatoryApproved;
    else if (key === 'delivered') currentSignatory = signatoryDelivered;
    else currentSignatory = signatoryCheckedReceived;

    setTypedSignName(currentSignatory.name);
    setIsSignModalOpen(true);

    // Give time for layout rendering and establish strokes
    setTimeout(() => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.strokeStyle = '#ea580c'; // Brand orange accent
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
        }
      }
    }, 150);
  };

  // Core Drawing logic
  const startScribble = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    setIsScribbling(true);
    let clientX, clientY;
    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const rect = canvas.getBoundingClientRect();
    ctx.beginPath();
    ctx.moveTo(clientX - rect.left, clientY - rect.top);
  };

  const drawScribbling = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isScribbling) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let clientX, clientY;
    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const rect = canvas.getBoundingClientRect();
    ctx.lineTo(clientX - rect.left, clientY - rect.top);
    ctx.stroke();
  };

  // Close signature and draw
  const stopScribbling = () => {
    setIsScribbling(false);
  };

  const clearSignatureCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const saveSignatureDetails = (method: 'drawn' | 'typed') => {
    if (!drawingSignatoryKey) return;
    let dataUrlImage: string | undefined = undefined;

    if (method === 'drawn') {
      const canvas = canvasRef.current;
      if (canvas) {
        dataUrlImage = canvas.toDataURL('image/png');
      }
    }

    const sigUpdate: DRSignatory = {
      name: typedSignName || 'Authorized Officer',
      date: new Date().toISOString().substring(0, 10),
      signatureImage: dataUrlImage,
      type: method
    };

    if (drawingSignatoryKey === 'prepared') setSignatoryPrepared(sigUpdate);
    else if (drawingSignatoryKey === 'approved') setSignatoryApproved(sigUpdate);
    else if (drawingSignatoryKey === 'delivered') setSignatoryDelivered(sigUpdate);
    else if (drawingSignatoryKey === 'checkedReceived') setSignatoryCheckedReceived(sigUpdate);

    setIsSignModalOpen(false);
    setDrawingSignatoryKey(null);
    showSuccess('Signature Captured', 'The document has been digitally certified successfully.');
  };

  // Submit and save handler
  const handleSaveDeliveryReceipt = async () => {
    if (!deliveredTo.trim()) {
      showError('Validation Failed', 'Please search and select or input a School Client name.');
      return;
    }

    if (hardwareItems.length === 0) {
      showError('Validation Failed', 'Please input at least one Hardware Item.');
      return;
    }

    setIsLoadingBundles(true); // Show loading active state spinner

    try {
      const computedTotalItems = hardwareItems.reduce((sum, item) => sum + Number(item.qty || 0), 0);

      if (isSupabaseConfigured) {
        // --- SUPABASE WRITE PATH ---
        const drPayload = {
          dr_no: drNo,
          date_accepted: dateOfAcceptance || new Date().toISOString().substring(0, 10),
          client_code: clientCode || 'CL-GEN-999',
          delivered_to: deliveredTo,
          address: address || '',
          agent: agent || '',
          contact_person: contactPerson || '',
          contact_no: contactNo || '',
          project: project || 'ACE',
          moa: moa || '',
          status: status,
          remarks: remarks || '',
          in_transit_date: (status === 'In Transit' || status === 'Delivered') ? (inTransitDate ? new Date(inTransitDate).toISOString() : new Date().toISOString()) : null,
          delivered_date: status === 'Delivered' ? (deliveredDate ? new Date(deliveredDate).toISOString() : new Date().toISOString()) : null
        };

        let dbError = null;
        if (isEditMode) {
          const { error } = await supabase
            .from('delivery_receipts')
            .update(drPayload)
            .eq('dr_no', drNo);
          dbError = error;
        } else {
          const { error } = await supabase
            .from('delivery_receipts')
            .insert([drPayload]);
          dbError = error;
        }

        if (dbError) throw dbError;

        // Clear sub-items in Edit Mode
        if (isEditMode) {
          await Promise.all([
            supabase.from('dr_hardware_items').delete().eq('dr_no', drNo),
            supabase.from('dr_service_items').delete().eq('dr_no', drNo),
            supabase.from('dr_signatories').delete().eq('dr_no', drNo)
          ]);
        }

        // Insert dr_hardware_items
        const hwPayloads = hardwareItems.map(item => ({
          dr_no: drNo,
          item_code: item.id?.startsWith('hw-') ? null : (item.id || null),
          description: item.description,
          qty: Number(item.qty || 1),
          unit: item.unit || 'pcs',
          specifications: item.specifications || '',
          remarks: item.remarks || ''
        }));
        if (hwPayloads.length > 0) {
          const { error: hwErr } = await supabase.from('dr_hardware_items').insert(hwPayloads);
          if (hwErr) throw hwErr;
        }

        // Insert dr_service_items
        const srvPayloads = serviceItems.map(item => ({
          dr_no: drNo,
          qty: Number(item.qty || 1),
          unit: item.unit || 'session',
          service_details: item.serviceDetails
        }));
        if (srvPayloads.length > 0) {
          const { error: srvErr } = await supabase.from('dr_service_items').insert(srvPayloads);
          if (srvErr) throw srvErr;
        }

        // Insert dr_signatories
        const sigsPayload = [
          {
            dr_no: drNo,
            role: 'Prepared By',
            name: signatoryPrepared.name || 'Sarah Connor',
            date_signed: signatoryPrepared.date ? new Date(signatoryPrepared.date).toISOString() : new Date().toISOString(),
            signature_image: signatoryPrepared.signatureImage || null,
            type: signatoryPrepared.type || 'typed'
          },
          {
            dr_no: drNo,
            role: 'Approved By',
            name: signatoryApproved.name || 'Jerald Dela Cruz',
            date_signed: signatoryApproved.date ? new Date(signatoryApproved.date).toISOString() : new Date().toISOString(),
            signature_image: signatoryApproved.signatureImage || null,
            type: signatoryApproved.type || 'typed'
          },
          {
            dr_no: drNo,
            role: 'Delivered By',
            name: signatoryDelivered.name || 'John Robert Pagala',
            date_signed: signatoryDelivered.date ? new Date(signatoryDelivered.date).toISOString() : new Date().toISOString(),
            signature_image: signatoryDelivered.signatureImage || null,
            type: signatoryDelivered.type || 'typed'
          },
          {
            dr_no: drNo,
            role: 'Received By',
            name: signatoryCheckedReceived.name || '',
            date_signed: signatoryCheckedReceived.date ? new Date(signatoryCheckedReceived.date).toISOString() : null,
            signature_image: signatoryCheckedReceived.signatureImage || null,
            type: signatoryCheckedReceived.type || 'pending'
          }
        ];
        const { error: sigsErr } = await supabase.from('dr_signatories').insert(sigsPayload);
        if (sigsErr) throw sigsErr;
      }

      // --- ALWAYS SYNC BACK TO LOCALSTORAGE TO ENSURE ABSOLUTE COMPATIBILITY ---
      const dbStr = localStorage.getItem(STORAGE_KEY) || '[]';
      const existingReceipts: any[] = JSON.parse(dbStr);

      const newDRRecord = {
        id: drNo,
        schoolName: deliveredTo,
        clientCode: clientCode || 'CL-GEN-999',
        agent: agent || 'Direct Store',
        project: project || 'ACE',
        date: dateOfAcceptance,
        status: status,
        inTransitDate: status === 'In Transit' || status === 'Delivered' ? inTransitDate : undefined,
        deliveredDate: status === 'Delivered' ? deliveredDate : undefined,
        totalItems: computedTotalItems,
        issuedBy: signatoryPrepared.name || 'Sarah Connor',
        deliveredBy: signatoryDelivered.name || 'Courier Cargo',
        receivedBy: signatoryCheckedReceived.name || '',
        remarks: remarks || '',
        hardwareItems,
        serviceItems,
        signatoryPrepared,
        signatoryApproved,
        signatoryDelivered,
        signatoryCheckedReceived,
        address,
        contactPerson,
        contactNo,
        moa
      };

      let updatedList: any[] = [];
      if (isEditMode) {
        updatedList = existingReceipts.map(r => (r.id === drNo || r.drNo === drNo) ? newDRRecord : r);
        showSuccess('Receipt Modified', `Delivery Receipt ${drNo} of client ${deliveredTo} updated.`);
      } else {
        updatedList = [newDRRecord, ...existingReceipts];
        showSuccess('Receipt Submitted', `Delivery Receipt ${drNo} created successfully with ${computedTotalItems} logs.`);
      }

      localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedList));
      navigate('/delivery-receipt');
    } catch (e: any) {
      console.error('Error saving record', e);
      showError('Database Write Error', e.message || 'Failed to save delivery receipt metadata securely.');
    } finally {
      setIsLoadingBundles(false);
    }
  };

  return (
    <div className={`w-full h-full p-4 lg:p-6 overflow-y-auto no-scrollbar font-sans ${isDarkMode ? 'text-slate-100 bg-slate-950' : 'text-slate-800 bg-slate-50'}`}>
      
      {/* HEADER CONTROLS */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-4 print:hidden">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/delivery-receipt')}
            className={`p-2.5 rounded-xl border transition-all hover:scale-105 cursor-pointer ${
              isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white' : 'bg-white border-slate-200 text-slate-500 hover:text-slate-800'
            }`}
            title="Go Back"
          >
            <ArrowLeft size={16} />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1 px-2.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-brand-orange/10 text-brand-orange border border-brand-orange/20">
                {isEditMode ? 'Modify Mode' : 'New Form Draft'}
              </span>
            </div>
            <h1 className="text-xl font-black mt-1 leading-tight tracking-tight">
              {isEditMode ? `Edit Delivery Acceptance: ${drNo}` : 'Create Delivery Acceptance Form'}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Print preview toggle */}
          <button
            onClick={() => setIsPrintPreviewActive(!isPrintPreviewActive)}
            className={`px-4 py-2.5 rounded-xl border text-[10px] font-black tracking-widest uppercase transition-all flex items-center gap-2 cursor-pointer shadow-xs ${
              isPrintPreviewActive
                ? 'bg-brand-orange border-brand-orange text-white'
                : isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800' : 'bg-white border-slate-200 text-slate-705 hover:bg-slate-50'
            }`}
          >
            <Eye size={14} />
            {isPrintPreviewActive ? 'Edit Interactive mode' : 'Form Print Preview'}
          </button>



          <button
            onClick={handleSaveDeliveryReceipt}
            className="px-5 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-widest text-white shadow-md active:scale-95 flex items-center gap-2 cursor-pointer transition-all hover:opacity-90"
            style={{ backgroundColor: 'var(--brand-accent)' }}
          >
            <Save size={14} strokeWidth={2.5} />
            {isEditMode ? 'Update Record' : 'Save & Publish'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* INTERACTIVE FORM SECTION */}
        <div className={`lg:col-span-12 space-y-6 ${isPrintPreviewActive ? 'hidden' : 'block'} print:hidden`}>
          
          {/* SECTION 1: CORE CLIENT & METADATA */}
          <div className={`p-4 rounded-xl border shadow-xs space-y-3.5 ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-150'}`}>
            <div className="flex items-center gap-2 border-b dark:border-slate-800 pb-2">
              <Building2 size={16} className="text-brand-orange" />
              <h2 className="text-xs font-black uppercase tracking-widest text-slate-400">Section 1: Client & Document Information</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              
              {/* DR NO CARD */}
              <div className="flex flex-col gap-0.5 relative">
                <label className="text-xs font-bold uppercase text-slate-400 tracking-wider">DR No. (Receipt Number)</label>
                <input
                  type="text"
                  placeholder="e.g., 00014-2627"
                  value={drNo}
                  onChange={(e) => setDrNo(e.target.value)}
                  className={`px-3 py-1 rounded-lg border text-sm font-semibold tracking-wider font-mono focus:outline-none focus:ring-1 focus:ring-brand-orange ${
                    isDarkMode ? 'bg-slate-950 border-slate-805 text-amber-500' : 'bg-slate-50 border-slate-200 text-brand-orange'
                  }`}
                />
              </div>

              {/* Date Box */}
              <div className="flex flex-col gap-0.5">
                <label className="text-xs font-bold uppercase text-slate-400 tracking-wider">Date Created</label>
                <div className="relative">
                  <Calendar size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="date"
                    value={dateOfAcceptance}
                    onChange={(e) => setDateOfAcceptance(e.target.value)}
                    className={`w-full px-3 py-1 rounded-lg border text-sm focus:outline-none ${
                      isDarkMode ? 'bg-slate-950 border-slate-805 text-white' : 'bg-slate-50 border-slate-200 text-slate-800'
                    }`}
                  />
                </div>
              </div>

              {/* Delivered To Dropdown & Input */}
              <div className="flex flex-col gap-0.5 sm:col-span-2 relative">
                <label className="text-xs font-bold uppercase text-slate-400 tracking-wider">Delivered To (School Client / Center)</label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Search standard schools or type manually..."
                    value={schoolSearchQuery}
                    onChange={(e) => {
                      setSchoolSearchQuery(e.target.value);
                      setDeliveredTo(e.target.value);
                      setIsSchoolDropdownOpen(true);
                    }}
                    onFocus={() => setIsSchoolDropdownOpen(true)}
                    className={`w-full px-3 py-1 rounded-lg border text-sm focus:outline-none ${
                      isDarkMode ? 'bg-slate-955 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-800'
                    }`}
                  />
                  {schoolSearchQuery && (
                    <button
                      onClick={() => {
                        setSchoolSearchQuery('');
                        setDeliveredTo('');
                        setClientCode('');
                        setAddress('');
                        setAgent('');
                      }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 border-none bg-transparent"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                {isSchoolDropdownOpen && filteredSchools.length > 0 && (
                  <div className={`absolute left-0 right-0 top-full mt-1 rounded-xl border shadow-xl z-50 p-1.5 max-h-56 overflow-y-auto ${
                    isDarkMode ? 'bg-slate-900 border-slate-850 text-white' : 'bg-white border-slate-200 text-slate-800'
                  }`}>
                    <p className="text-[10px] font-bold text-brand-orange uppercase p-1.5 tracking-wide border-b border-b-slate-100 dark:border-b-indigo-950/20 mb-1">
                      Matched School Database Records
                    </p>
                    {filteredSchools.map((s, i) => (
                      <button
                        key={`${s.name}-${i}`}
                        type="button"
                        onClick={() => handleSelectSchool(s)}
                        className={`w-full text-left p-2 rounded-lg text-sm leading-tight transition-all flex flex-col gap-0.5 ${
                          isDarkMode ? 'hover:bg-slate-950 hover:text-amber-400' : 'hover:bg-amber-50 hover:text-brand-orange'
                        }`}
                      >
                        <span className="font-bold">{s.name}</span>
                        <span className="text-[11px] text-slate-400 font-mono">Code: {s.customer_code} • Sales Team: {s.sales_team}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Client Code Box */}
              <div className="flex flex-col gap-0.5">
                <label className="text-xs font-bold uppercase text-slate-400 tracking-wider">Client Code</label>
                <div className="relative">
                  <Tag size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold" />
                  <input
                    type="text"
                    placeholder="e.g., C00000231(GS)"
                    value={clientCode}
                    onChange={(e) => setClientCode(e.target.value)}
                    className={`w-full px-3 py-1 rounded-lg border text-sm focus:outline-none ${
                      isDarkMode ? 'bg-slate-950 border-slate-805 text-mono' : 'bg-slate-50 border-slate-200 text-slate-800'
                    }`}
                  />
                </div>
              </div>

              {/* Address input */}
              <div className="flex flex-col gap-0.5 sm:col-span-2">
                <label className="text-xs font-bold uppercase text-slate-400 tracking-wider">Address Location</label>
                <input
                  type="text"
                  placeholder="ASSUMPTION ROAD, 2600 BAGUIO CITY, BEN"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className={`px-3 py-1 rounded-lg border text-sm focus:outline-none ${
                    isDarkMode ? 'bg-slate-950 border-slate-805 text-white' : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                />
              </div>

              {/* Agent Representative Selection */}
              <div className="flex flex-col gap-0.5">
                <label className="text-xs font-bold uppercase text-slate-400 tracking-wider">Sales Representative / Agent</label>
                <input
                  type="text"
                  placeholder="Team Gina"
                  value={agent}
                  onChange={(e) => setAgent(e.target.value)}
                  className={`px-3 py-1 rounded-lg border text-sm focus:outline-none ${
                    isDarkMode ? 'bg-slate-950 border-slate-805 text-white' : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                />
              </div>

              {/* Contact Person */}
              <div className="flex flex-col gap-0.5">
                <label className="text-xs font-bold uppercase text-slate-400 tracking-wider">Contact Person</label>
                <div className="relative">
                  <User size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Principal or IT Admin"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    className={`w-full px-3 py-1 rounded-lg border text-sm focus:outline-none ${
                      isDarkMode ? 'bg-slate-950 border-slate-805 text-white' : 'bg-slate-50 border-slate-200 text-slate-800'
                    }`}
                  />
                </div>
              </div>

              {/* Contact Number */}
              <div className="flex flex-col gap-0.5">
                <label className="text-xs font-bold uppercase text-slate-400 tracking-wider">Contact No.</label>
                <input
                  type="text"
                  placeholder="0917-XXX-YYYY"
                  value={contactNo}
                  onChange={(e) => setContactNo(e.target.value)}
                  className={`px-3 py-1 rounded-lg border text-sm focus:outline-none ${
                    isDarkMode ? 'bg-slate-950 border-slate-805 text-white' : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                />
              </div>

              {/* Project Name */}
              <div className="flex flex-col gap-0.5">
                <label className="text-xs font-bold uppercase text-slate-400 tracking-wider">Project</label>
                <div className="relative">
                  <select
                    value={project}
                    onChange={(e) => setProject(e.target.value)}
                    className={`w-full px-3 py-1 rounded-lg border text-sm focus:outline-none appearance-none pr-8 cursor-pointer ${
                      isDarkMode ? 'bg-slate-950 border-slate-805 text-white' : 'bg-slate-50 border-slate-200 text-slate-800'
                    }`}
                  >
                    <option value="">Select Project...</option>
                    <option value="ACE">ACE</option>
                    <option value="HUB">HUB</option>
                    <option value="NGS">NGS</option>
                    <option value="TEACH">TEACH</option>
                    <option value="OTHER">OTHER</option>
                  </select>
                  <ChevronDown size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                </div>
              </div>

              {/* MOA Period range */}
              <div className="flex flex-col gap-0.5 sm:col-span-2">
                <label className="text-xs font-bold uppercase text-slate-400 tracking-wider">Memorandum of Agreement MOA (School Years)</label>
                <input
                  type="text"
                  placeholder="S.Y. 2023 TO S.Y. 2024 TO S.Y. 2025-26"
                  value={moa}
                  onChange={(e) => setMoa(e.target.value)}
                  className={`px-3 py-1 rounded-lg border text-sm focus:outline-none ${
                    isDarkMode ? 'bg-slate-950 border-slate-805 text-white' : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                />
              </div>

            </div>
          </div>

          {/* SECTION 2: HARDWARE CARDS SPECIFICATION */}
          <div className={`p-4 rounded-xl border shadow-xs space-y-3.5 ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-150'}`}>
            <div className="flex items-center justify-between border-b dark:border-slate-800 pb-2.5 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <ListPlus size={16} className="text-brand-orange" />
                <h2 className="text-xs font-black uppercase tracking-widest text-slate-400">Section 2: Hardware Delivered Items</h2>
              </div>
              <div className="flex gap-1.5 relative">
                <button
                  type="button"
                  onClick={addHardwareRow}
                  className="px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wider bg-brand-orange/10 hover:bg-brand-orange/20 text-brand-orange border border-brand-orange/20 transition-all flex items-center gap-1 cursor-pointer text-center"
                >
                  <Plus size={12} strokeWidth={3} />
                  Add Hardware Row
                </button>

                {project && (availableBundles.length > 0 || project === 'ACE') && (
                  <div className="relative" ref={bundleDropdownRef}>
                    <button
                      type="button"
                      onClick={() => setIsBundleDropdownOpen(!isBundleDropdownOpen)}
                      className="px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wider bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/20 transition-all flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkles size={12} />
                      {isLoadingBundles ? 'Loading...' : selectedBundleDropdown || 'Add Bundle'}
                      <ChevronDown size={10} className="transition-transform duration-200" style={{ transform: isBundleDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)' }} />
                    </button>
                    {isBundleDropdownOpen && (
                      <div className="absolute right-0 top-full mt-1 w-60 rounded-xl border border-slate-100 bg-white p-1 shadow-lg dark:bg-slate-900 dark:border-slate-800 z-50 text-left max-h-60 overflow-y-auto">
                        <div className="px-2 py-1 text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 mb-1">
                          Database Bundles
                        </div>
                        {availableBundles.map((bName) => (
                          <button
                            key={bName}
                            type="button"
                            onClick={() => {
                              setSelectedBundleDropdown(bName);
                              handleApplyBundle(bName);
                              setIsBundleDropdownOpen(false);
                            }}
                            className="w-full text-left px-2.5 py-1.5 text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-350 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer transition-colors"
                          >
                            {bName}
                          </button>
                        ))}
                        {availableBundles.length === 0 && (
                          <div className="px-2.5 py-1.5 text-[10px] text-slate-400 italic">
                            No synced bundles found
                          </div>
                        )}
                        {project === 'ACE' && (
                          <>
                            <div className="px-2 py-1 mt-1.5 text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider border-t border-b border-slate-100 dark:border-slate-800 mb-1 pt-1">
                              Standard Packages
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedBundleDropdown('Tablet Classroom Bundle');
                                addAceBundle('classroom');
                                setIsBundleDropdownOpen(false);
                              }}
                              className="w-full text-left px-2.5 py-1.5 text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-350 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer transition-colors"
                            >
                              Tablet Classroom (50 + 1)
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedBundleDropdown('SIB Bundle');
                                addAceBundle('sib');
                                setIsBundleDropdownOpen(false);
                              }}
                              className="w-full text-left px-2.5 py-1.5 text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-350 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer transition-colors"
                            >
                              Interactive Board (1 SIB)
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-3">
              {hardwareItems.map((row, index) => (
                <div 
                  key={row.id} 
                  className={`p-3 rounded-xl border flex flex-col gap-2 relative transition-all duration-200 ${
                    isDarkMode ? 'bg-slate-950/20 border-slate-801 hover:border-slate-700' : 'bg-slate-50/50 border-slate-105 hover:border-slate-200'
                  }`}
                >
                  {/* Delete Hardware row button top-right */}
                  <button
                    type="button"
                    onClick={() => removeHardwareRow(row.id)}
                    className="absolute top-3 right-3 p-1 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10 border-none bg-transparent cursor-pointer transition-colors"
                    title="Remove Hardware row"
                  >
                    <Trash2 size={13} />
                  </button>

                  <div className="text-xs font-extrabold text-brand-orange font-mono select-none">
                    Hardware Unit #{index + 1}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    
                    {/* Quantity Box */}
                    <div className="sm:col-span-2 flex flex-col gap-0.5">
                      <label className="text-xs font-bold text-slate-500 uppercase">Qty</label>
                      <input
                        type="number"
                        min="1"
                        value={row.qty}
                        onChange={(e) => updateHardwareRow(row.id, { qty: Number(e.target.value) })}
                        className={`w-full px-2.5 py-1 rounded-lg border text-sm text-center font-bold font-mono focus:outline-none ${
                          isDarkMode ? 'bg-slate-955 border-slate-800 text-white' : 'bg-white border-slate-205 text-slate-800'
                        }`}
                      />
                    </div>

                    {/* Unit Box */}
                    <div className="sm:col-span-2 flex flex-col gap-0.5">
                      <label className="text-xs font-bold text-slate-500 uppercase">Unit</label>
                      <input
                        type="text"
                        placeholder="unit/pcs"
                        value={row.unit}
                        onChange={(e) => updateHardwareRow(row.id, { unit: e.target.value })}
                        className={`w-full px-2 py-1 rounded-lg border text-sm text-center font-bold focus:outline-none ${
                          isDarkMode ? 'bg-slate-955 border-slate-800 text-white' : 'bg-white border-slate-205 text-slate-800'
                        }`}
                      />
                    </div>

                    {/* Description autocomplete input */}
                    <div className="sm:col-span-8 flex flex-col gap-0.5 relative text-left">
                      <label className="text-xs font-bold text-slate-500 uppercase">Item Description Specification</label>
                      <div className="relative">
                        <input
                          type="text"
                          placeholder="Search actual inventory stock or input manually"
                          value={hardwareSearchQueries[row.id] !== undefined ? hardwareSearchQueries[row.id] : row.description}
                          onChange={(e) => {
                            const val = e.target.value;
                            setHardwareSearchQueries(prev => ({ ...prev, [row.id]: val }));
                            updateHardwareRow(row.id, { description: val });
                            setHardwareDropdownOpens(prev => ({ ...prev, [row.id]: true }));
                          }}
                          onFocus={() => setHardwareDropdownOpens(prev => ({ ...prev, [row.id]: true }))}
                          className={`w-full px-2.5 py-1 rounded-lg border text-sm focus:outline-none pr-8 ${
                            isDarkMode ? 'bg-slate-955 border-slate-800 text-white' : 'bg-white border-slate-205 text-slate-800'
                          }`}
                        />
                        {row.description && (
                          <button
                            onClick={() => {
                              updateHardwareRow(row.id, { description: '', specifications: '', unit: 'pcs' });
                              setHardwareSearchQueries(prev => ({ ...prev, [row.id]: '' }));
                            }}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 border-none bg-transparent"
                          >
                            <X size={11} />
                          </button>
                        )}
                      </div>

                      {/* Dropdown catalog */}
                      {hardwareDropdownOpens[row.id] && (() => {
                        const searchQueryInput = (hardwareSearchQueries[row.id] !== undefined ? hardwareSearchQueries[row.id] : row.description || '').toLowerCase();
                        const matchedInventoryOptions = resolvedInventoryItems.filter(item => 
                          (item.item_name || '').toLowerCase().includes(searchQueryInput) ||
                          (item.item_code || '').toLowerCase().includes(searchQueryInput)
                        );

                        return (
                          <div className={`absolute left-0 right-0 top-full mt-1 rounded-xl border shadow-xl z-30 p-1 max-h-40 overflow-y-auto ${
                            isDarkMode ? 'bg-slate-955 border-slate-800 text-white' : 'bg-white border-slate-205 text-slate-800'
                          }`}>
                            {matchedInventoryOptions.map((hc, codeIdx) => (
                              <button
                                key={`${hc.item_code}-${codeIdx}`}
                                type="button"
                                onClick={() => handleSelectHardwareItem(row.id, hc)}
                                className={`w-full text-left p-2 rounded-lg text-xs leading-normal transition-all flex flex-col gap-0.5 ${
                                  isDarkMode ? 'hover:bg-slate-900 hover:text-amber-400' : 'hover:bg-amber-50 hover:text-brand-orange'
                                }`}
                              >
                                <span className="font-bold text-slate-800 dark:text-slate-100">{hc.item_name}</span>
                                <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono mt-0.5">
                                  <span>Code: {hc.item_code}</span>
                                  <span className="font-extrabold text-emerald-600 dark:text-emerald-400">Available Stock: {hc.total_quantity}</span>
                                </div>
                              </button>
                            ))}
                            {matchedInventoryOptions.length === 0 && (
                              <p className="p-3 text-xs italic text-slate-400 text-center">No inventory items found</p>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-1 text-left">
                    {/* Item Specifications (Serial no) */}
                    <div className="flex flex-col gap-0.5">
                      <label className="text-xs font-bold text-slate-500 uppercase">Item Specifications / Serial Numbers (Optional)</label>
                      <input
                        type="text"
                        placeholder="e.g., NXKS7SP00141509F333400, Core i7 16G"
                        value={row.specifications}
                        onChange={(e) => updateHardwareRow(row.id, { specifications: e.target.value })}
                        className={`px-3 py-1 rounded-lg border text-sm font-mono focus:outline-none ${
                          isDarkMode ? 'bg-slate-955 border-slate-808 text-white' : 'bg-white border-slate-205 text-slate-800'
                        }`}
                      />
                    </div>

                    {/* Remarks field */}
                    <div className="flex flex-col gap-0.5">
                      <label className="text-xs font-bold text-slate-500 uppercase">Specific Target Remarks</label>
                      <input
                        type="text"
                        placeholder="e.g., ELEM DEPT. Replacement 6-6573"
                        value={row.remarks}
                        onChange={(e) => updateHardwareRow(row.id, { remarks: e.target.value })}
                        className={`px-3 py-1 rounded-lg border text-sm focus:outline-none ${
                          isDarkMode ? 'bg-slate-955 border-slate-808 text-white' : 'bg-white border-slate-205 text-slate-805'
                        }`}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {hardwareItems.length === 0 && (
              <p className="text-xs p-4 italic text-slate-400 text-center dark:bg-slate-950/20 rounded-xl">
                No hardware units drafted. Click "Add Hardware Row" to populate equipment.
              </p>
            )}
          </div>

          {/* GENERAL REMARKS */}
          <div className={`p-4 rounded-xl border shadow-xs text-left ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-150'}`}>
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Additional Receipt Instructions or Dispatch notes</label>
            <textarea
              rows={3}
              placeholder="Provide delivery routing conditions or remarks for Logistics drivers..."
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className={`w-full p-2.5 rounded-lg border text-sm focus:outline-none mt-2 ${
                isDarkMode ? 'bg-slate-955 border-slate-800 text-white' : 'bg-slate-50 border-slate-150 text-slate-800'
              }`}
            />
          </div>

        </div>

        {/* PRINT / PREVIEW RENDER PANEL MATCHING PHOENIX LAYOUT */}
        <div className={`lg:col-span-12 print:block ${isPrintPreviewActive ? 'block' : 'hidden'}`}>
          <div className="border bg-white text-zinc-900 p-8 shadow-md rounded-2xl relative select-none print:shadow-none print:border-none print:p-0 max-w-4xl mx-auto font-sans">
            {/* Header branding logo section (Screenshot requested by user) */}
            <div className="flex items-center justify-center mb-1 pb-1">
              <img 
                src="https://www.phoenix.com.ph/wp-content/uploads/2026/06/Screenshot-2026-06-04-093703.png"
                alt="Phoenix Publishing House Logo Header"
                className="w-full object-contain max-h-[85px]"
                referrerPolicy="no-referrer"
              />
            </div>

            {/* Document title & top right date blocks */}
            <div className="flex items-center justify-between mt-2.5">
              <div className="w-1/4" />
              <div className="w-2/4 text-center">
                <h2 className="text-[14px] font-black tracking-widest text-zinc-900 uppercase font-sans">
                  DELIVERY ACCEPTANCE
                </h2>
              </div>

              {/* Box container for Date and DR No. matching paper sketch */}
              <div className="w-1/4 flex justify-end">
                <div className="border border-zinc-500 rounded-sm overflow-hidden shrink-0 text-center text-[10px] w-[165px] leading-tight">
                  <div className="border-b border-zinc-500 p-1 flex items-center justify-between px-2 bg-zinc-50">
                    <span className="font-bold text-zinc-500 uppercase">Date:</span>
                    <span className="font-mono font-bold text-zinc-800">
                      {dateOfAcceptance ? new Date(dateOfAcceptance).toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' }) : '--/--/----'}
                    </span>
                  </div>
                  <div className="p-1 flex items-center justify-between px-2 bg-zinc-100/50">
                    <span className="font-bold text-zinc-500 uppercase">DR No.</span>
                    <span className="font-mono font-bold text-zinc-900 tracking-wider">
                      {drNo || '00014-2627'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Client information fields grid */}
            <div className="grid grid-cols-12 gap-y-2 text-[10px] text-left mt-4 pb-4 border-b border-zinc-300">
              
              <div className="col-span-7 flex items-end pr-4">
                <span className="w-24 shrink-0 font-bold text-zinc-700">Delivered to</span>
                <span className="font-semibold text-zinc-500 mr-1.5">:</span>
                <span className="font-black text-zinc-900 border-b border-zinc-300 flex-grow pb-0.5 truncate pl-1">
                  {deliveredTo || 'ST. LOUIS SCHOOL (CENTER), INC.'}
                </span>
              </div>
              <div className="col-span-5 flex items-end">
                <span className="w-20 shrink-0 font-bold text-zinc-700">Client Code</span>
                <span className="font-semibold text-zinc-500 mr-1.5">:</span>
                <span className="font-mono font-bold text-zinc-900 border-b border-zinc-300 flex-grow pb-0.5 pl-1">
                  {clientCode || 'C00000231(GS)'}
                </span>
              </div>

              <div className="col-span-7 flex items-end pr-4">
                <span className="w-24 shrink-0 font-bold text-zinc-700">Address</span>
                <span className="font-semibold text-zinc-500 mr-1.5">:</span>
                <span className="font-medium text-zinc-800 border-b border-zinc-300 flex-grow pb-0.5 truncate pl-1">
                  {address || 'ASSUMPTION ROAD, 2600 BAGUIO CITY, BEN'}
                </span>
              </div>
              <div className="col-span-5 flex items-end">
                <span className="w-20 shrink-0 font-bold text-zinc-700">Agent</span>
                <span className="font-semibold text-zinc-500 mr-1.5">:</span>
                <span className="font-semibold text-zinc-850 border-b border-zinc-300 flex-grow pb-0.5 pl-1">
                  {agent || 'Team Gina'}
                </span>
              </div>

              <div className="col-span-7 flex items-end pr-4">
                <span className="w-24 shrink-0 font-bold text-zinc-700">Contact Person</span>
                <span className="font-semibold text-zinc-500 mr-1.5">:</span>
                <span className="font-medium text-zinc-800 border-b border-zinc-350 flex-grow pb-0.5 pl-1 truncate">
                  {contactPerson || <span className="text-zinc-300">__________________________________________</span>}
                </span>
              </div>
              <div className="col-span-5 flex items-end">
                <span className="w-20 shrink-0 font-bold text-zinc-700">Project</span>
                <span className="font-semibold text-zinc-500 mr-1.5">:</span>
                <span className="font-bold text-zinc-950 border-b border-zinc-300 flex-grow pb-0.5 pl-1 truncate">
                  {project || 'ARALINKS ACE'}
                </span>
              </div>

              <div className="col-span-7 flex items-end pr-4">
                <span className="w-24 shrink-0 font-bold text-zinc-700">Contact No.</span>
                <span className="font-semibold text-zinc-500 mr-1.5">:</span>
                <span className="font-medium text-zinc-800 border-b border-zinc-300 flex-grow pb-0.5 pl-1">
                  {contactNo || <span className="text-zinc-300">__________________________________________</span>}
                </span>
              </div>
              <div className="col-span-5 flex items-end">
                <span className="w-20 shrink-0 font-bold text-zinc-700">MOA</span>
                <span className="font-semibold text-zinc-500 mr-1.5">:</span>
                <span className="font-semibold text-zinc-805 border-b border-zinc-300 flex-grow pb-0.5 pl-1 truncate">
                  {moa || 'S.Y. 2023 TO S.Y. 2024 TO S.Y. 2025-26'}
                </span>
              </div>

            </div>

            {/* HARDWARE ITEMS TABLE (Matches physical style closely) */}
            <div className="mt-4 text-[9.5px] text-left">
              <table className="w-full border-collapse border border-zinc-400">
                <thead>
                  <tr className="bg-zinc-100 text-[8.5px] font-black uppercase text-zinc-650 border-b border-zinc-400">
                    <th className="border-r border-zinc-400 px-2.5 py-1.5 text-center w-14">Quantity</th>
                    <th className="border-r border-zinc-400 px-2.5 py-1.5 text-center w-14">Unit</th>
                    <th className="border-r border-zinc-400 px-3 py-1.5 text-left w-1/2">Description</th>
                    <th className="border-r border-zinc-400 px-3 py-1.5 text-left">Specifications</th>
                    <th className="px-3 py-1.5 text-left">Remarks</th>
                  </tr>
                </thead>
                <tbody className="text-[9.5px]">
                  {/* Category Indicator Row mimicking paper template */}
                  <tr className="border-b border-zinc-300 font-bold text-zinc-800 bg-zinc-50/70">
                    <td className="border-r border-zinc-300 py-1 text-center"></td>
                    <td className="border-r border-zinc-300 py-1 text-center"></td>
                    <td colSpan={3} className="px-3 py-1 font-black uppercase tracking-wider text-[8.5px] text-zinc-700">
                      Hardware
                    </td>
                  </tr>

                  {hardwareItems.map((hw, idx) => (
                    <tr key={hw.id || idx} className="border-b border-zinc-200">
                      <td className="border-r border-zinc-400 px-2 py-1 text-center font-bold font-mono text-zinc-900">{hw.qty}</td>
                      <td className="border-r border-zinc-400 px-2 py-1 text-center text-zinc-600 font-sans">{hw.unit}</td>
                      <td className="border-r border-zinc-400 px-3 py-1 font-black text-zinc-900 truncate max-w-[210px]" title={hw.description}>{hw.description || '------'}</td>
                      <td className="border-r border-zinc-400 px-3 py-1 font-mono text-[9px] text-zinc-650 truncate max-w-[150px]" title={hw.specifications}>{hw.specifications || '------'}</td>
                      <td className="px-3 py-1 text-zinc-600 truncate max-w-[140px]" title={hw.remarks}>{hw.remarks || '------'}</td>
                    </tr>
                  ))}
                  {/* Fill empty lines up to 8 rows for that notepad look */}
                  {Array.from({ length: Math.max(0, 8 - hardwareItems.length) }).map((_, i) => (
                    <tr key={`empty-hw-${i}`} className="h-[21px] border-b border-zinc-200">
                      <td className="border-r border-zinc-400"></td>
                      <td className="border-r border-zinc-400"></td>
                      <td className="border-r border-zinc-400"></td>
                      <td className="border-r border-zinc-400"></td>
                      <td></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>



            {/* Document Remarks/Footnotes */}
            {remarks && (
              <div className="mt-3.5 p-2 rounded border border-zinc-200 text-left text-[8.5px] leading-relaxed text-zinc-500 font-sans">
                <span className="font-extrabold text-[#FF6A00] uppercase block mb-0.5">Dispatcher / Routing Notes:</span>
                {remarks}
              </div>
            )}

            {/* SIGNATURE FIELDS AT THE BOTTOM (A high-fidelity 2x2 paper document signatory section) */}
            <div className="mt-6 pt-4 border-t border-zinc-300 grid grid-cols-2 gap-x-12 gap-y-5 text-left leading-snug text-[10px]">
              
              {/* Row 1 Column 1: Prepared */}
              <div className="space-y-1.5 flex flex-col justify-between">
                <div>
                  <span className="text-[9px] font-bold uppercase text-zinc-600 block">Prepared by/ Date:</span>
                </div>
                <div 
                  onClick={() => openSignatureModal('prepared')}
                  className="h-14 border border-dashed border-zinc-200 rounded hover:bg-zinc-50 cursor-pointer relative overflow-hidden flex items-center justify-center transition-all"
                >
                  {signatoryPrepared.signatureImage ? (
                    <img src={signatoryPrepared.signatureImage} alt="Prepared Sig" className="object-contain h-full w-44 opacity-95 scale-100" />
                  ) : signatoryPrepared.name ? (
                    <div className="text-zinc-400 text-center font-mono opacity-50 flex items-center gap-1">
                      <PenTool size={10} className="text-brand-orange" />
                      <span className="text-[7.5px] font-bold uppercase">Click to Sign</span>
                    </div>
                  ) : (
                    <span className="text-zinc-300 text-[9px] italic">Sign here</span>
                  )}
                </div>
                <div className="text-center font-sans">
                  <span className="font-extrabold text-zinc-900 border-b border-zinc-400 block pb-0.5 max-w-[200px] mx-auto text-[10px] uppercase tracking-wide leading-none">{signatoryPrepared.name || 'Bianca Aguinaldo'}</span>
                  <span className="text-[8px] text-zinc-400 font-bold uppercase tracking-wider mt-1 block">Printed Name/Signature</span>
                </div>
              </div>

              {/* Row 1 Column 2: Delivered/Installed */}
              <div className="space-y-1.5 flex flex-col justify-between">
                <div>
                  <span className="text-[9px] font-bold uppercase text-zinc-600 block">Delivered/Installed by/ Date:</span>
                </div>
                <div 
                  onClick={() => openSignatureModal('delivered')}
                  className="h-14 border border-dashed border-zinc-200 rounded hover:bg-zinc-50 cursor-pointer relative overflow-hidden flex items-center justify-center transition-all"
                >
                  {signatoryDelivered.signatureImage ? (
                    <img src={signatoryDelivered.signatureImage} alt="Delivered Sig" className="object-contain h-full w-44 opacity-95 scale-100" />
                  ) : signatoryDelivered.name ? (
                    <div className="text-zinc-400 text-center font-mono opacity-50 flex items-center gap-1">
                      <PenTool size={10} className="text-brand-orange" />
                      <span className="text-[7.5px] font-bold uppercase">Click to Sign</span>
                    </div>
                  ) : (
                    <span className="text-zinc-300 text-[9px] italic">Sign here</span>
                  )}
                </div>
                <div className="text-center font-sans">
                  <span className="font-extrabold text-zinc-900 border-b border-zinc-400 block pb-0.5 max-w-[240px] mx-auto text-[10px] uppercase tracking-wide leading-none">c/o DID STAFF: {signatoryDelivered.name || 'JOHN ROBERT PAGALA'}</span>
                  <span className="text-[8px] text-zinc-440 font-bold uppercase tracking-wider mt-1 block">Printed Name/Signature/Date</span>
                </div>
              </div>

              {/* Row 2 Column 1: Approved */}
              <div className="space-y-1.5 flex flex-col justify-between">
                <div>
                  <span className="text-[9px] font-bold uppercase text-zinc-600 block">Approved by/ Date:</span>
                </div>
                <div 
                  onClick={() => openSignatureModal('approved')}
                  className="h-14 border border-dashed border-zinc-200 rounded hover:bg-zinc-50 cursor-pointer relative overflow-hidden flex items-center justify-center transition-all"
                >
                  {signatoryApproved.signatureImage ? (
                    <img src={signatoryApproved.signatureImage} alt="Approved Sig" className="object-contain h-full w-44 opacity-95 scale-100" />
                  ) : signatoryApproved.name ? (
                    <div className="text-zinc-400 text-center font-mono opacity-50 flex items-center gap-1">
                      <PenTool size={10} className="text-brand-orange" />
                      <span className="text-[7.5px] font-bold uppercase">Click to Sign</span>
                    </div>
                  ) : (
                    <span className="text-zinc-300 text-[9px] italic">Sign here</span>
                  )}
                </div>
                <div className="text-center font-sans">
                  <span className="font-extrabold text-zinc-900 border-b border-zinc-400 block pb-0.5 max-w-[200px] mx-auto text-[10px] uppercase tracking-wide leading-none">{signatoryApproved.name || 'JERALD DELA CRUZ'}</span>
                  <span className="text-[8px] text-zinc-440 font-bold uppercase tracking-wider mt-1 block">Printed Name/Signature</span>
                </div>
              </div>

              {/* Row 2 Column 2: Checked and Received */}
              <div className="space-y-1.5 flex flex-col justify-between">
                <div>
                  <span className="text-[9px] font-bold uppercase text-zinc-650 block">CHECKED and Received the above articles in good order and condition:</span>
                </div>
                <div 
                  onClick={() => openSignatureModal('checkedReceived')}
                  className="h-14 border border-dashed border-zinc-250 rounded bg-orange-50/5 hover:bg-orange-50/15 cursor-pointer relative overflow-hidden flex items-center justify-center transition-all"
                >
                  {signatoryCheckedReceived.signatureImage ? (
                    <img src={signatoryCheckedReceived.signatureImage} alt="Received Sig" className="object-contain h-full w-44 opacity-95 scale-100" />
                  ) : signatoryCheckedReceived.name ? (
                    <div className="text-zinc-400 text-center font-mono opacity-50 flex items-center gap-1">
                      <PenTool size={10} className="text-brand-orange" />
                      <span className="text-[7.5px] font-bold uppercase">Click to Sign</span>
                    </div>
                  ) : (
                    <div className="text-center font-mono flex items-center justify-center gap-1">
                      <PenTool size={10} className="text-brand-orange animate-bounce" />
                      <span className="text-[7.5px] text-brand-orange font-bold uppercase tracking-wider">Receiver Sign</span>
                    </div>
                  )}
                </div>
                <div className="text-center font-sans">
                  <div className="max-w-[200px] mx-auto">
                    <input
                      type="text"
                      placeholder="Enter receiver name..."
                      value={signatoryCheckedReceived.name}
                      onChange={(e) => setSignatoryCheckedReceived(prev => ({ ...prev, name: e.target.value }))}
                      className="w-full text-center font-extrabold border-b border-zinc-400 focus:outline-none focus:border-brand-orange text-zinc-900 pb-0.5 leading-none text-[10px] uppercase bg-transparent"
                    />
                  </div>
                  <span className="text-[8px] text-zinc-440 font-bold uppercase tracking-wider mt-1 block">Printed Name/Signature/Date</span>
                </div>
              </div>

            </div>

            {/* Document Footnote standard alignment */}
            <div className="mt-8 border-t border-zinc-300 pt-3.5 flex items-center justify-between text-[8px] text-zinc-400 font-mono">
              <span>* Please fill up remarks field if necessary</span>
              <span className="font-bold">page 1 of 1</span>
              <span>cc: FPH I.T. Dept., Customer</span>
            </div>
          </div>
        </div>

      </div>

      {/* CORE DRIVER CANVAS MODAL FOR SCRIBBLED SIGNATURES */}
      {isSignModalOpen && (
        <div className="fixed inset-0 bg-black/65 backdrop-blur-xs z-[2000] flex items-center justify-center p-4">
          <div className={`p-6 rounded-2xl border shadow-2xl max-w-md w-full text-left font-sans ${
            isDarkMode ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-150 text-slate-800'
          }`}>
            <div className="flex items-center justify-between border-b pb-3 mb-4.5 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <PenTool size={15} className="text-brand-orange" />
                <h3 className="text-sm font-black uppercase tracking-wider">
                  Scribble Smart Signature
                </h3>
              </div>
              <button
                onClick={() => setIsSignModalOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-600 border-none bg-transparent cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="space-y-4">
              
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-black uppercase text-slate-400">Printed Signatory Name</label>
                <input
                  type="text"
                  placeholder="Enter Signee printed name..."
                  value={typedSignName}
                  onChange={(e) => setTypedSignName(e.target.value)}
                  className={`px-3 py-1.5 rounded-lg border text-xs focus:outline-none ${
                    isDarkMode ? 'bg-slate-950 border-slate-805 text-white animate-pulse' : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-black uppercase text-slate-400 flex items-center justify-between">
                  <span>Draw Signature Area</span>
                  <button
                    type="button"
                    onClick={clearSignatureCanvas}
                    className="text-[9px] text-[#FF6A00] uppercase font-black hover:underline cursor-pointer border-none bg-transparent"
                  >
                    Clear Slate
                  </button>
                </label>

                {/* Sign Canvas block */}
                <canvas
                  ref={canvasRef}
                  width={380}
                  height={150}
                  onMouseDown={startScribble}
                  onMouseMove={drawScribbling}
                  onMouseUp={stopScribbling}
                  onMouseLeave={stopScribbling}
                  onTouchStart={startScribble}
                  onTouchMove={drawScribbling}
                  onTouchEnd={stopScribbling}
                  className="w-full bg-zinc-50 dark:bg-slate-950/40 border border-zinc-250 dark:border-slate-800 rounded-xl cursor-[url(pencil.png),_pointer] h-[150px] touch-none"
                />
              </div>

              <p className="text-[9.5px] text-slate-400 leading-normal italic text-center">
                * Drag mouse or finger draw signature onto the white canvas correctly. Electronic signatures hold equal priority weights.
              </p>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => saveSignatureDetails('typed')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                    isDarkMode ? 'bg-slate-800 text-slate-350 hover:text-white' : 'bg-slate-100 text-slate-650 hover:bg-slate-200'
                  }`}
                >
                  Use Printed Name Only
                </button>

                <button
                  type="button"
                  onClick={() => saveSignatureDetails('drawn')}
                  className="px-4.5 py-2 rounded-xl text-xs font-black uppercase text-white shadow bg-brand-orange inline-flex items-center gap-1.5 active:scale-95 cursor-pointer transition-all hover:opacity-90"
                >
                  <Check size={14} strokeWidth={3} />
                  Authorize & Apply
                </button>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* PENDING BUNDLE MULTIPLIER MODAL */}
      {pendingBundle && (
        <div className="fixed inset-0 bg-black/65 backdrop-blur-xs z-[2000] flex items-center justify-center p-4">
          <div className={`p-6 rounded-2xl border shadow-2xl max-w-sm w-full text-left font-sans ${
            isDarkMode ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-150 text-slate-800'
          }`}>
            <div className="flex items-center justify-between border-b pb-3 mb-4.5 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Sparkles size={15} className="text-amber-500" />
                <h3 className="text-sm font-black uppercase tracking-wider">
                  Apply Bundle Configuration
                </h3>
              </div>
              <button
                onClick={() => setPendingBundle(null)}
                className="p-1 rounded text-slate-400 hover:text-slate-600 border-none bg-transparent cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <p className="text-[11px] text-slate-400 dark:text-slate-500 mb-4 font-medium">
              You are applying the bundle configuration <span className="font-bold text-slate-700 dark:text-white uppercase">"{pendingBundle}"</span> to your active hardware delivery.
            </p>

            <div className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-black uppercase text-slate-400">Multiplier (Number of Bundles)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={bundleQuantity || ''}
                  onChange={(e) => setBundleQuantity(e.target.value.replace(/[^0-9]/g, ''))}
                  autoFocus
                  className={`px-3 py-2 rounded-lg border text-sm font-bold font-mono focus:outline-none ${
                    isDarkMode ? 'bg-slate-950 border-slate-805 text-white' : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                  placeholder="1"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setPendingBundle(null)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                    isDarkMode ? 'bg-slate-800 text-slate-350 hover:text-white' : 'bg-slate-100 text-slate-650 hover:bg-slate-200'
                  }`}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={confirmApplyBundle}
                  className="px-4.5 py-2 rounded-xl text-xs font-black uppercase text-white shadow bg-brand-orange inline-flex items-center gap-1.5 active:scale-95 cursor-pointer transition-all hover:opacity-90"
                >
                  <Check size={14} strokeWidth={3} />
                  Confirm & Apply
                </button>
              </div>

            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default CreateDeliveryReceiptPage;
