import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  Search, Plus, Trash2, Edit3, ChevronDown, ChevronUp, Loader2, 
  Calendar, FileText, ShoppingCart, Truck, School, User, 
  Settings, CheckCircle2, AlertCircle, X, Layers, Bell, ClipboardList, AppWindow, Play
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { toTitleCase } from '../lib/utils';
import { useNotification } from './NotificationProvider';

interface DesignatedHardwareItem {
  item_code: string;
  item_name: string;
  quantity: number;
}

interface SchoolMonitoringRecord {
  id: string;
  customer_code: string;
  school_name: string;
  program: string; // ACE, HUB, NGS, TEACH, OTHER
  sales_team: string;
  class_opening: string;
  target_deployment_date: string;
  status: number; // 1 to 7
  status_dates: Record<number, string>; // status step -> Date string
  items: DesignatedHardwareItem[];
  created_at?: string;
  updated_at?: string;
}

interface SchoolOption {
  id: string;
  name: string;
  customer_code: string;
  sales_team: string;
}

interface InventoryOption {
  item_code: string;
  item_name: string;
  total_quantity: number;
}

const STATUS_STEPS = [
  { step: 1, label: 'Received initial Document', icon: FileText },
  { step: 2, label: 'Received latest Document', icon: Layers },
  { step: 3, label: 'Creation of Item request', icon: ClipboardList },
  { step: 4, label: 'Received Item Request by Admin', icon: Bell },
  { step: 5, label: 'Purchased Order by Admin', icon: ShoppingCart },
  { step: 6, label: 'In Transit', icon: Truck },
  { step: 7, label: 'Delivered Date to School', icon: School }
];

// Helper to format date into "DD MMM YYYY" (e.g. 02 May 2024)
const formatStepDate = (dateStr: string) => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return dateStr;
  const day = String(date.getDate()).padStart(2, '0');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  return `${day} ${month} ${year}`;
};

const getTodayString = () => {
  const d = new Date();
  return d.toISOString().split('T')[0];
};

const MOCK_MONITORING_RECORDS: SchoolMonitoringRecord[] = [
  {
    id: 'mock-1',
    customer_code: 'SCH-2026-001',
    school_name: 'St. Mary Polytechnic College',
    program: 'ACE',
    sales_team: 'Luzon Elite Sales Force',
    class_opening: '2026-06-15',
    target_deployment_date: '2026-06-08',
    status: 5,
    status_dates: {
      1: '2026-05-02',
      2: '2026-05-03',
      3: '2026-05-04',
      4: '2026-05-05',
      5: '2026-05-06',
      6: '',
      7: ''
    },
    items: [
      { item_code: 'INVD0000336', item_name: 'Acer A15 Laptop Steel Gray', quantity: 15 },
      { item_code: 'INVD0000344', item_name: 'Acer Laptop Charger Thin Pin', quantity: 15 }
    ]
  },
  {
    id: 'mock-2',
    customer_code: 'SCH-2026-042',
    school_name: 'Quezon Science High School',
    program: 'NGS',
    sales_team: 'NCR Academic Alliance',
    class_opening: '2026-07-20',
    target_deployment_date: '2026-07-10',
    status: 3,
    status_dates: {
      1: '2026-05-15',
      2: '2026-05-18',
      3: '2026-05-22',
      4: '',
      5: '',
      6: '',
      7: ''
    },
    items: [
      { item_code: 'INVD0000410', item_name: 'Smart Interactive Board (SIB) 65"', quantity: 1 }
    ]
  }
];

const generateUUID = () => {
  try {
    return crypto.randomUUID();
  } catch (e) {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }
};

export const SchoolMonitoring: React.FC<{ isDarkMode?: boolean }> = ({ isDarkMode = false }) => {
  const { showSuccess, showError, showInfo } = useNotification();
  const [records, setRecords] = useState<SchoolMonitoringRecord[]>([]);
  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [inventory, setInventory] = useState<InventoryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);

  // Form states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formStep, setFormStep] = useState(1); // steps/pages in the creation modal: 1, 2, 3
  const [editingRecord, setEditingRecord] = useState<SchoolMonitoringRecord | null>(null);
  
  const [selectedSchoolName, setSelectedSchoolName] = useState('');
  const [program, setProgram] = useState('ACE');
  const [customerCode, setCustomerCode] = useState('');
  const [salesTeam, setSalesTeam] = useState('');
  const [classOpening, setClassOpening] = useState('');
  const [targetDeploymentDate, setTargetDeploymentDate] = useState('');
  const [currentStatus, setCurrentStatus] = useState<number>(1);
  const [statusDates, setStatusDates] = useState<Record<number, string>>({
    1: '', 2: '', 3: '', 4: '', 5: '', 6: '', 7: ''
  });
  const [formItems, setFormItems] = useState<DesignatedHardwareItem[]>([]);
  const [bundlesForProgram, setBundlesForProgram] = useState<{ name: string; items: { item_code: string; item_name: string; quantity: number }[] }[]>([]);

  // Load bundles from supabase if available
  const fetchBundles = useCallback(async (prog: string) => {
    if (!isSupabaseConfigured) {
      setBundlesForProgram([]);
      return;
    }
    try {
      const { data, error } = await supabase
        .from('bundle_items')
        .select('bundle, item_code, description, quantity')
        .eq('program', prog)
        .is('archived_at', null);

      if (!error && data && data.length > 0) {
        const grouped: Record<string, { item_code: string; item_name: string; quantity: number }[]> = {};
        data.forEach((row: any) => {
          const bName = row.bundle || 'Standard Bundle';
          if (!grouped[bName]) {
            grouped[bName] = [];
          }
          grouped[bName].push({
            item_code: row.item_code,
            item_name: row.description || '',
            quantity: Number(row.quantity) || 1
          });
        });
        const bundleList = Object.entries(grouped).map(([name, items]) => ({
          name,
          items
        }));
        setBundlesForProgram(bundleList);
      } else {
        setBundlesForProgram([]);
      }
    } catch (err) {
      console.warn('Could not load bundle items from database:', err);
      setBundlesForProgram([]);
    }
  }, []);

  useEffect(() => {
    if (isFormOpen && program) {
      fetchBundles(program);
    } else {
      setBundlesForProgram([]);
    }
  }, [isFormOpen, program, fetchBundles]);

  // Sub-controls in form
  const [selectedHardwareToAdd, setSelectedHardwareToAdd] = useState('');
  const [hardwareQtyToAdd, setHardwareQtyToAdd] = useState<number>(1);
  const [useQuickAdd, setUseQuickAdd] = useState(false);
  const [quickSelections, setQuickSelections] = useState<Record<string, { checked: boolean; qty: number }>>({});

  // When inventory changes, initialize quick selections
  useEffect(() => {
    const initial: Record<string, { checked: boolean; qty: number }> = {};
    inventory.forEach(inv => {
      initial[inv.item_code] = { checked: false, qty: 1 };
    });
    setQuickSelections(initial);
  }, [inventory]);

  const handleQuickCheckboxChange = (code: string, checked: boolean) => {
    setQuickSelections(prev => {
      const existing = prev[code] || { checked: false, qty: 1 };
      return {
        ...prev,
        [code]: { ...existing, checked }
      };
    });
  };

  const handleQuickQtyChange = (code: string, qty: number) => {
    setQuickSelections(prev => {
      const existing = prev[code] || { checked: false, qty: 1 };
      return {
        ...prev,
        [code]: { ...existing, qty: Math.max(1, qty) }
      };
    });
  };

  const applyMultiHardwareSelection = () => {
    const itemsToAdd: DesignatedHardwareItem[] = [];
    Object.entries(quickSelections).forEach(([code, data]) => {
      const val = data as { checked: boolean; qty: number };
      if (val && val.checked) {
        const invItem = inventory.find(i => i.item_code === code);
        if (invItem) {
          itemsToAdd.push({
            item_code: invItem.item_code,
            item_name: invItem.item_name,
            quantity: val.qty
          });
        }
      }
    });

    if (itemsToAdd.length === 0) {
      showInfo('No selection', 'No hardware items checked. Tick checkboxes in the grid first!');
      return;
    }

    // Merge into formItems
    setFormItems(prev => {
      const updated = [...prev];
      itemsToAdd.forEach(toAdd => {
        const idx = updated.findIndex(item => item.item_code === toAdd.item_code);
        if (idx > -1) {
          updated[idx].quantity += toAdd.quantity;
        } else {
          updated.push(toAdd);
        }
      });
      return updated;
    });

    // Reset checkboxes
    setQuickSelections(prev => {
      const reset = { ...prev };
      Object.keys(reset).forEach(k => {
        reset[k] = { ...reset[k], checked: false, qty: 1 };
      });
      return reset;
    });

    showSuccess('Success', `Appended selected hardware items to school assets list.`);
  };

  // Scheduled class opening changes and adds 45 days to Target Deployment Date automatically
  const handleClassOpeningChange = (dateVal: string) => {
    setClassOpening(dateVal);
    if (dateVal) {
      const date = new Date(dateVal);
      if (!isNaN(date.getTime())) {
        date.setDate(date.getDate() + 45);
        const yyyy = date.getFullYear();
        const mm = String(date.getMonth() + 1).padStart(2, '0');
        const dd = String(date.getDate()).padStart(2, '0');
        setTargetDeploymentDate(`${yyyy}-${mm}-${dd}`);
      }
    } else {
      setTargetDeploymentDate('');
    }
  };

  // Automate Stage step completion dates based on item requests and delivery receipts
  const automateStages = async (schoolName: string) => {
    if (!schoolName) return;

    let transitDateVal = '';
    let deliveredDateVal = '';
    
    // Evaluate delivery receipts (local logs)
    try {
      const drLocal = localStorage.getItem('aralinks_delivery_receipts');
      if (drLocal) {
        const receipts = JSON.parse(drLocal) as any[];
        
        // Find receipt with Transit status
        const transitDR = receipts.find(r => 
          r.schoolName?.trim().toLowerCase() === schoolName.trim().toLowerCase() && 
          r.status === 'In Transit'
        );
        if (transitDR) {
          transitDateVal = transitDR.inTransitDate || transitDR.date || '';
        }

        // Find receipt with Delivered status
        const deliveredDR = receipts.find(r => 
          r.schoolName?.trim().toLowerCase() === schoolName.trim().toLowerCase() && 
          r.status === 'Delivered'
        );
        if (deliveredDR) {
          deliveredDateVal = deliveredDR.deliveredDate || deliveredDR.date || '';
        }
      }
    } catch (err) {
      console.warn('Could not load delivery receipts for auto-matching:', err);
    }

    // Evaluate item requests (database queries)
    let creationDateVal = '';
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('item_requests')
          .select('control_no, date, created_at')
          .eq('school_name', schoolName)
          .not('status', 'in', '("Deleted","Rejected")')
          .order('date', { ascending: false })
          .limit(1);

        if (!error && data && data.length > 0) {
          // Use req date or format created_at date
          creationDateVal = data[0].date || data[0].created_at?.split('T')[0] || '';
        }
      } catch (e) {
        console.warn('Item request query for automation failed:', e);
      }
    }

    // Update form dates
    setStatusDates(prev => {
      const updated = { ...prev };
      if (creationDateVal) {
        updated[3] = creationDateVal;
      }
      if (transitDateVal) {
        updated[6] = transitDateVal;
      }
      if (deliveredDateVal) {
        updated[7] = deliveredDateVal;
      }
      return updated;
    });

    // Advance progress step level dynamically if steps have dates calculated
    setCurrentStatus(prev => {
      if (deliveredDateVal) return 7;
      if (transitDateVal) return 6;
      if (creationDateVal) return Math.max(prev, 3);
      return prev;
    });

    if (creationDateVal || transitDateVal || deliveredDateVal) {
      showInfo('AI Automation', `Synchronized real-time status dates: ${creationDateVal ? 'Item Request (Step 3)' : ''} ${transitDateVal ? 'Transit (Step 6)' : ''} ${deliveredDateVal ? 'Delivered (Step 7)' : ''}`);
    }
  };

  // Fetch core lists
  const fetchInitialData = useCallback(async () => {
    setLoading(true);
    try {
      // 1. Fetch schools
      let fetchedSchools: SchoolOption[] = [];
      if (isSupabaseConfigured) {
        const { data: schoolsData } = await supabase
          .from('schools')
          .select('id, name, customer_code, sales_team')
          .order('name');
        
        if (schoolsData) {
          fetchedSchools = schoolsData.map((s: any) => ({
            id: s.id,
            name: s.name,
            customer_code: s.customer_code || '',
            sales_team: s.sales_team || ''
          }));
        }
      }
      setSchools(fetchedSchools);

      // 2. Fetch inventory list
      let fetchedInventory: InventoryOption[] = [];
      if (isSupabaseConfigured) {
        const { data: invData } = await supabase
          .from('view_inventory_summary')
          .select('item_code, item_name, total_quantity');
        if (invData) {
          fetchedInventory = invData.map((i: any) => ({
            item_code: i.item_code,
            item_name: i.item_name,
            total_quantity: Number(i.total_quantity) || 0
          }));
        }
      }
      setInventory(fetchedInventory);

      // 3. Fetch Monitoring records
      // We check if Supabase has table 'school_monitoring'.
      // If table query fails, fallback to localStorage.
      let monitoringData: SchoolMonitoringRecord[] = [];
      let successFromDB = false;
      
      if (isSupabaseConfigured) {
        try {
          const { data, error } = await supabase
            .from('school_monitoring')
            .select('*');
          
          if (error) {
            console.error('Supabase school_monitoring fetch failed:', error);
            showError(
              'Database Connectivity Notice', 
              `Failed to fetch from school_monitoring: ${error.message} (Code: ${error.code}). Using local offline cache in the meantime.`
            );
          } else if (data) {
            if (data.length === 0) {
              // Remote table is successfully connected but currently empty!
              // Try loading from localStorage, falling back to full MOCK_MONITORING_RECORDS
              const local = localStorage.getItem('aralinks_school_monitoring');
              if (local) {
                monitoringData = JSON.parse(local);
              } else {
                monitoringData = MOCK_MONITORING_RECORDS;
              }
              
              // Automatically seed the empty database table with these records on the fly
              // so they reflect immediately in the database and also visually!
              setTimeout(async () => {
                try {
                  const payloads = monitoringData.map(rec => ({
                    id: rec.id,
                    customer_code: rec.customer_code,
                    school_name: rec.school_name,
                    program: rec.program,
                    sales_team: rec.sales_team,
                    class_opening: rec.class_opening,
                    target_deployment_date: rec.target_deployment_date,
                    status: rec.status,
                    status_dates: rec.status_dates,
                    items: rec.items,
                    updated_at: new Date().toISOString()
                  }));

                  const { error: seedError } = await supabase
                    .from('school_monitoring')
                    .upsert(payloads, { onConflict: 'customer_code' });

                  if (seedError) {
                    console.error('On-the-fly table seeding failed:', seedError);
                    showError(
                      'Seeding Failed', 
                      `Connected to school_monitoring but could not insert seed rows: ${seedError.message}. Make sure the table is set to unrestricted.`
                    );
                  } else {
                    console.log('Seeded empty database table successfully on-the-fly');
                  }
                } catch (sErr: any) {
                  console.warn('Silent seeding of empty DB table failed:', sErr);
                }
              }, 500);

            } else {
              // Database has active data rows, parse and load them cleanly
              monitoringData = data.map((row: any) => ({
                id: row.id,
                customer_code: row.customer_code,
                school_name: row.school_name,
                program: row.program || 'OTHER',
                sales_team: row.sales_team,
                class_opening: row.class_opening,
                target_deployment_date: row.target_deployment_date,
                status: Number(row.status) || 1,
                status_dates: typeof row.status_dates === 'string' 
                  ? JSON.parse(row.status_dates) 
                  : (row.status_dates || { 1: '', 2: '', 3: '', 4: '', 5: '', 6: '', 7: '' }),
                items: typeof row.items === 'string' ? JSON.parse(row.items) : (row.items || [])
              }));
            }
            successFromDB = true;
          }
        } catch (e: any) {
          console.warn('Could not fetch from Supabase school_monitoring table, falling back to localStorage:', e);
        }
      }

      if (!successFromDB) {
        const local = localStorage.getItem('aralinks_school_monitoring');
        if (local) {
          monitoringData = JSON.parse(local);
        } else {
          // Sync seed mock data to localStorage
          localStorage.setItem('aralinks_school_monitoring', JSON.stringify(MOCK_MONITORING_RECORDS));
          monitoringData = MOCK_MONITORING_RECORDS;
        }
      }

      setRecords(monitoringData);
    } catch (err) {
      console.error('Error fetching data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  // Persists monitoring data
  const persistRecords = async (newRecords: SchoolMonitoringRecord[]) => {
    setRecords(newRecords);
    // Always save to localStorage
    localStorage.setItem('aralinks_school_monitoring', JSON.stringify(newRecords));

    // Try to save to Supabase
    if (isSupabaseConfigured) {
      try {
        const payloads = newRecords.map(rec => ({
          id: rec.id, // Write actual direct ID consistently so there are no local vs remote ID mismatches
          customer_code: rec.customer_code,
          school_name: rec.school_name,
          program: rec.program,
          sales_team: rec.sales_team,
          class_opening: rec.class_opening,
          target_deployment_date: rec.target_deployment_date,
          status: rec.status,
          status_dates: rec.status_dates,
          items: rec.items,
          updated_at: new Date().toISOString()
        }));

        const { error } = await supabase
          .from('school_monitoring')
          .upsert(payloads, { onConflict: 'customer_code' });

        if (error) {
          console.error('Supabase bulk upsert error:', error);
          showError(
            'Supabase Write Error',
            `Changes were saved locally, but NOT uploaded to Supabase: ${error.message} (Code: ${error.code}). Make sure to disable RLS or set permissive policies.`
          );
        } else {
          console.log('Successfully synced all school monitoring records to Supabase');
        }
      } catch (err: any) {
        console.warn('Supabase DB Sync failed. Data is fully persisted locally first:', err);
        showError('Supabase Sync Failed', err?.message || 'Database connection is offline.');
      }
    }
  };

  // Handle selected school autofills
  const handleSchoolChange = (schoolName: string) => {
    setSelectedSchoolName(schoolName);
    const matched = schools.find(s => s.name === schoolName);
    if (matched) {
      setCustomerCode(matched.customer_code);
      setSalesTeam(matched.sales_team);
      automateStages(matched.name);
    } else {
      setCustomerCode('');
      setSalesTeam('');
    }
  };

  // Add Item to creation list
  const addHardwareItem = () => {
    if (!selectedHardwareToAdd) return;
    const invItem = inventory.find(i => i.item_code === selectedHardwareToAdd);
    if (!invItem) return;

    // Check if duplicate and validate available stock limit
    const existingIdx = formItems.findIndex(item => item.item_code === selectedHardwareToAdd);
    const existingQty = existingIdx > -1 ? formItems[existingIdx].quantity : 0;
    const requestedTotal = existingQty + hardwareQtyToAdd;

    if (requestedTotal > invItem.total_quantity) {
      showError(
        'Insufficient Stock',
        `Quantity exceeds available stock. Available inventory for "${invItem.item_name}" is ${invItem.total_quantity} unit(s). You have already added ${existingQty} unit(s) to the list.`
      );
      return;
    }

    if (existingIdx > -1) {
      const updated = [...formItems];
      updated[existingIdx].quantity += hardwareQtyToAdd;
      setFormItems(updated);
    } else {
      setFormItems([...formItems, {
        item_code: invItem.item_code,
        item_name: invItem.item_name,
        quantity: hardwareQtyToAdd
      }]);
    }
    setSelectedHardwareToAdd('');
    setHardwareQtyToAdd(1);
    showSuccess('Added successfully', `Designated hardware item added to list`);
  };

  // Determine active bundles for currently selected program
  const activeBundles = useMemo(() => {
    if (bundlesForProgram.length > 0) {
      return bundlesForProgram;
    }
    if (program === 'ACE') {
      return [
        {
          name: 'ACE Standard Classroom Bundle',
          items: [
            { item_code: 'INVD0000336', item_name: 'Acer A15 Laptop Steel Gray', quantity: 15 },
            { item_code: 'INVD0000344', item_name: 'Acer Laptop Charger Thin Pin', quantity: 15 }
          ]
        }
      ];
    }
    return [];
  }, [bundlesForProgram, program]);

  // Apply batch bundle dispatch with stock capping
  const applyBundleBatch = (bundleName: string) => {
    const bToApply = activeBundles.find(b => b.name === bundleName);
    if (!bToApply) return;

    const updated = [...formItems];
    let addedCount = 0;
    let cappedCount = 0;

    bToApply.items.forEach(bItem => {
      // Find inventory stock
      const invItem = inventory.find(i => i.item_code === bItem.item_code);
      if (invItem) {
        const existingIdx = updated.findIndex(item => item.item_code === bItem.item_code);
        const existingQty = existingIdx > -1 ? updated[existingIdx].quantity : 0;
        
        const maxStock = invItem.total_quantity;
        const requestedToAdd = bItem.quantity;
        
        const remainingToMax = maxStock - existingQty;
        if (remainingToMax <= 0) {
          cappedCount++;
          return;
        }

        const actualQtyToAdd = Math.min(requestedToAdd, remainingToMax);
        if (actualQtyToAdd < requestedToAdd) {
          cappedCount++;
        }

        if (actualQtyToAdd > 0) {
          if (existingIdx > -1) {
            updated[existingIdx].quantity += actualQtyToAdd;
          } else {
            updated.push({
              item_code: bItem.item_code,
              item_name: bItem.item_name || invItem.item_name,
              quantity: actualQtyToAdd
            });
          }
          addedCount++;
        }
      } else {
        console.warn(`Bundle item ${bItem.item_code} not found in inventory.`);
      }
    });

    setFormItems(updated);
    if (addedCount > 0) {
      if (cappedCount > 0) {
        showInfo(
          'Bundle Appended with Limits',
          `Added items from "${bundleName}" but some quantities were capped or skipped based on available stocks.`
        );
      } else {
        showSuccess('Batch Bundle Loaded', `Successfully added all items from "${bundleName}" to equipment list.`);
      }
    } else {
      showError('Stock Unavailable', `Could not add items. All requested items are already at or above maximum stock limit.`);
    }
  };

  // Remove Item from creation list
  const removeHardwareItem = (code: string) => {
    setFormItems(formItems.filter(item => item.item_code !== code));
  };

  // Handle Open Create Form
  const openCreateForm = () => {
    setEditingRecord(null);
    setFormStep(1);
    setSelectedSchoolName('');
    setProgram('ACE');
    setCustomerCode('');
    setSalesTeam('');
    setClassOpening('');
    setTargetDeploymentDate('');
    setCurrentStatus(1);
    const today = getTodayString();
    setStatusDates({
      1: '', 2: '', 3: '', 4: '', 5: '', 6: '', 7: ''
    });
    setFormItems([]);
    setIsFormOpen(true);
  };

  // Handle Open Edit Form
  const openEditForm = (record: SchoolMonitoringRecord, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setEditingRecord(record);
    setFormStep(1);
    setSelectedSchoolName(record.school_name);
    setProgram(record.program || 'ACE');
    setCustomerCode(record.customer_code);
    setSalesTeam(record.sales_team);
    setClassOpening(record.class_opening);
    setTargetDeploymentDate(record.target_deployment_date);
    setCurrentStatus(record.status);
    setStatusDates({ ...record.status_dates });
    setFormItems([...record.items]);
    setIsFormOpen(true);
    automateStages(record.school_name);
  };

  // Delete Action
  const handleDeleteRecord = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (window.confirm('Are you sure you want to delete this monitoring record?')) {
      const newRecs = records.filter(r => r.id !== id);
      
      // If synced DB is configured, attempt to delete
      if (isSupabaseConfigured) {
        try {
          await supabase.from('school_monitoring').delete().eq('id', id);
        } catch (err) {
          console.warn(err);
        }
      }
      
      await persistRecords(newRecs);
      if (selectedRecordId === id) setSelectedRecordId(null);
      showSuccess('Deleted Record', 'School monitoring record has been deleted');
    }
  };

  // Quick State change action (1 to 7)
  const handleQuickStatusChange = async (recordId: string, directStatus: number, e?: React.ChangeEvent<HTMLSelectElement>) => {
    if (e) {
      e.stopPropagation();
      directStatus = Number(e.target.value);
    }
    const today = getTodayString();
    
    const updated = records.map(r => {
      if (r.id === recordId) {
        const newDates = { ...r.status_dates };
        // Populate current step date if empty
        if (!newDates[directStatus]) {
          newDates[directStatus] = today;
        }
        return {
          ...r,
          status: directStatus,
          status_dates: newDates
        };
      }
      return r;
    });

    await persistRecords(updated);
    showSuccess('Status Updated', `Successfully changed status step to ${directStatus}`);
  };

  // Submit Creation/Edit
  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSchoolName) {
      showError('Form invalid', 'Please select a School name');
      return;
    }
    if (formItems.length === 0) {
      showError('Form invalid', 'Please designate at least one hardware item');
      return;
    }

    setSaving(true);
    try {
      let updatedRecs: SchoolMonitoringRecord[] = [];
      const today = getTodayString();
      const finalStatusDates = { ...statusDates };
      
      // Keep dates clean
      if (!finalStatusDates[currentStatus]) {
        finalStatusDates[currentStatus] = today;
      }

      if (editingRecord) {
        // Edit Mode
        updatedRecs = records.map(r => {
          if (r.id === editingRecord.id) {
            return {
              ...r,
              school_name: selectedSchoolName,
              program: program,
              customer_code: customerCode,
              sales_team: salesTeam,
              class_opening: classOpening,
              target_deployment_date: targetDeploymentDate,
              status: currentStatus,
              status_dates: finalStatusDates,
              items: formItems,
              updated_at: new Date().toISOString()
            };
          }
          return r;
        });
        showSuccess('Record Saved', 'Successfully updated school monitoring parameters');
      } else {
        // Create Mode
        const newRecord: SchoolMonitoringRecord = {
          id: generateUUID(),
          school_name: selectedSchoolName,
          program: program,
          customer_code: customerCode,
          sales_team: salesTeam,
          class_opening: classOpening,
          target_deployment_date: targetDeploymentDate,
          status: currentStatus,
          status_dates: finalStatusDates,
          items: formItems,
          created_at: new Date().toISOString()
        };
        updatedRecs = [newRecord, ...records];
        showSuccess('Record Created', 'Successfully added school to dispatch tracking');
      }

      await persistRecords(updatedRecs);
      setIsFormOpen(false);
    } catch (err) {
      console.error(err);
      showError('Failed to save', 'Could not sync monitoring metadata changes');
    } finally {
      setSaving(false);
    }
  };

  // Update a single date in the step list manually inside the Create/Edit form
  const handleUpdateStepDate = (stepNo: number, val: string) => {
    setStatusDates(prev => {
      const updatedDates = {
        ...prev,
        [stepNo]: val
      };
      
      // Determine the highest step (1 to 7) that has an assigned date
      let highestStep = 1;
      for (let s = 1; s <= 7; s++) {
        if (updatedDates[s] && updatedDates[s].trim() !== '') {
          highestStep = s;
        }
      }
      setCurrentStatus(highestStep);
      return updatedDates;
    });
  };

  // Filter list
  const filteredRecords = useMemo(() => {
    if (!searchQuery) return records;
    const query = searchQuery.toLowerCase();
    return records.filter(r => 
      r.school_name.toLowerCase().includes(query) ||
      (r.program && r.program.toLowerCase().includes(query)) ||
      r.customer_code.toLowerCase().includes(query) ||
      r.sales_team.toLowerCase().includes(query)
    );
  }, [records, searchQuery]);

  return (
    <div className="w-full h-full flex flex-col overflow-auto p-4 lg:p-6 text-slate-800 dark:text-slate-100 font-sans">
      
      {/* Header section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl lg:text-2xl font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
            <Layers className="text-brand-orange animate-pulse" size={24} />
            School Monitoring Dashboard
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Realtime 7-Step Deployment Status, autofill schools, and asset distribution tracking
          </p>
        </div>
        
        <button
          onClick={openCreateForm}
          className="px-4 py-2 bg-brand-orange text-white rounded-xl text-xs font-bold uppercase tracking-wider hover:opacity-90 active:scale-95 transition-all flex items-center gap-1.5 self-start md:self-auto cursor-pointer"
        >
          <Plus size={15} strokeWidth={3} />
          Monitor New School
        </button>
      </div>

      {loading ? (
        <div className="flex-grow flex flex-col items-center justify-center p-12">
          <Loader2 className="animate-spin text-brand-orange mb-3" size={32} />
          <p className="text-sm text-slate-400 italic">Reading synchronization parameters...</p>
        </div>
      ) : (
        <div className="flex-grow flex flex-col gap-6">
          
          {/* SEARCH BAR */}
          <div className="relative w-full max-w-md">
            <span className="absolute inset-y-0 left-3 flex items-center text-slate-400">
              <Search size={16} />
            </span>
            <input
              type="text"
              placeholder="Search school name, customer code, or sales team..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border-slate-200 dark:border-slate-800 border bg-white dark:bg-slate-900 rounded-xl text-sm focus:outline-none focus:ring-1 focus:ring-brand-orange text-slate-800 dark:text-white"
            />
          </div>

          {/* MAIN MONITORING TABLE */}
          <div className="border border-slate-200 dark:border-slate-850 bg-white dark:bg-slate-900 rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                    <th className="px-5 py-3 text-[10px] font-black uppercase text-slate-450 tracking-wider">Customer Code</th>
                    <th className="px-5 py-3 text-[10px] font-black uppercase text-slate-450 tracking-wider">School Name</th>
                    <th className="px-5 py-3 text-[10px] font-black uppercase text-slate-450 tracking-wider">Program</th>
                    <th className="px-5 py-3 text-[10px] font-black uppercase text-slate-450 tracking-wider">Sales Team</th>
                    <th className="px-5 py-3 text-[10px] font-black uppercase text-slate-450 tracking-wider">Class Opening</th>
                    <th className="px-5 py-3 text-[10px] font-black uppercase text-slate-450 tracking-wider">Target Date</th>
                    <th className="px-5 py-3 text-[10px] font-black uppercase text-slate-450 tracking-wider">Deployment Status</th>
                    <th className="px-5 py-3 text-[10px] font-black uppercase text-slate-450 tracking-wider text-center">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRecords.map((record) => {
                    const isSelected = selectedRecordId === record.id;
                    const activeStepConfig = STATUS_STEPS.find(s => s.step === record.status) || STATUS_STEPS[0];
                    const StepIcon = activeStepConfig.icon;

                    const getProgramColor = (p: string) => {
                      const norm = (p || 'OTHER').trim().toUpperCase();
                      if (norm === 'ACE') return 'bg-purple-100 text-purple-700 dark:bg-purple-500/10 dark:text-purple-400 border border-purple-200/50';
                      if (norm === 'HUB') return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border border-emerald-200/50';
                      if (norm === 'NGS') return 'bg-blue-100 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400 border border-blue-200/50';
                      if (norm === 'TEACH') return 'bg-rose-100 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400 border border-rose-200/50';
                      return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200/50';
                    };

                    return (
                      <React.Fragment key={record.id}>
                        {/* Table Row */}
                        <tr 
                          onClick={() => setSelectedRecordId(isSelected ? null : record.id)}
                          className={`border-b border-slate-100 dark:border-slate-800/60 hover:bg-slate-50/50 dark:hover:bg-slate-800/35 transition-all cursor-pointer ${
                            isSelected ? 'bg-amber-500/[0.04] dark:bg-brand-orange/5' : ''
                          }`}
                        >
                          <td className="px-5 py-4 text-xs font-bold font-mono text-slate-500 dark:text-slate-400">
                            {record.customer_code}
                          </td>
                          <td className="px-5 py-4 text-sm font-extrabold text-slate-800 dark:text-slate-100">
                            {record.school_name}
                          </td>
                          <td className="px-5 py-4 text-xs">
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${getProgramColor(record.program)}`}>
                              {record.program || 'OTHER'}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-xs text-slate-600 dark:text-slate-300 font-semibold">
                            {record.sales_team}
                          </td>
                          <td className="px-5 py-4 text-xs text-slate-500 dark:text-slate-400 font-mono">
                            {record.class_opening ? formatStepDate(record.class_opening) : '--'}
                          </td>
                          <td className="px-5 py-4 text-xs text-slate-550 dark:text-slate-400 font-mono">
                            {record.target_deployment_date ? formatStepDate(record.target_deployment_date) : '--'}
                          </td>
                          
                          {/* Status Badge cell */}
                          <td className="px-5 py-4 min-w-[200px]" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center gap-2">
                              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-brand-orange/10 text-brand-orange border border-indigo-500/10">
                                <span className="w-4 h-4 rounded-full bg-brand-orange text-white flex items-center justify-center text-[9px] font-extrabold">
                                  {record.status}
                                </span>
                                {activeStepConfig.label}
                              </span>
                              
                              {/* Quick selector dropdown */}
                              <select
                                value={record.status}
                                onChange={(e) => handleQuickStatusChange(record.id, Number(e.target.value), e)}
                                className="px-1.5 py-0.5 border border-slate-250 dark:border-slate-750 bg-white dark:bg-slate-900 rounded-md text-[10px] font-bold text-slate-500 focus:outline-none"
                              >
                                {STATUS_STEPS.map(s => (
                                  <option key={s.step} value={s.step}>Step {s.step}</option>
                                ))}
                              </select>
                            </div>
                          </td>

                          {/* Action cell */}
                          <td className="px-5 py-4 text-center" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={(e) => openEditForm(record, e)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-amber-500 hover:bg-amber-100 dark:hover:bg-amber-500/15 transition-all"
                                title="Edit parameters"
                              >
                                <Edit3 size={13} />
                              </button>
                              <button
                                onClick={(e) => handleDeleteRecord(record.id, e)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-100 dark:hover:bg-red-500/15 transition-all"
                                title="Remove and archive"
                              >
                                <Trash2 size={13} />
                              </button>
                              {isSelected ? <ChevronUp size={14} className="text-brand-orange" /> : <ChevronDown size={14} className="text-slate-400" />}
                            </div>
                          </td>
                        </tr>

                        {/* Expandable designated items details and step tracker (REFER TO IMAGE TIMELINE) */}
                        {isSelected && (
                          <tr>
                            <td colSpan={7} className="px-6 py-5 bg-slate-50/60 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-800">
                              <div className="space-y-6">
                                
                                {/* 7-STEP REPLICA VISUAL TIMELINE FROM THE USER IMAGE */}
                                <div className="space-y-3">
                                  <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                                    <Layers size={13} className="text-brand-orange" />
                                    Step-by-Step Deployment Stage Track
                                  </h3>
                                  
                                  <div className="relative w-full pt-4 pb-8 overflow-x-auto no-scrollbar">
                                    {/* Connection Line */}
                                    <div className="absolute top-[40px] left-[5%] right-[5%] h-1 bg-slate-200 dark:bg-slate-800 z-0 rounded-full" />
                                    
                                    {/* Connection Highlight (Up to current active step) */}
                                    <div 
                                      className="absolute top-[40px] left-[5%] h-1 bg-brand-orange z-0 transition-all duration-500 rounded-full"
                                      style={{ width: `${Math.min(100, Math.max(0, (record.status - 1) * (90 / 6)))}%` }}
                                    />
                                    
                                    <div className="relative flex justify-between min-w-[850px] z-10 px-4">
                                      {STATUS_STEPS.map((col) => {
                                        const stepActive = col.step <= record.status;
                                        const stepCurrent = col.step === record.status;
                                        const ColIcon = col.icon;
                                        const stepDate = record.status_dates[col.step];

                                        return (
                                          <div key={col.step} className="flex flex-col items-center text-center w-[12%] shrink-0">
                                            {/* Number Label */}
                                            <span className={`text-[11px] font-black mb-3 w-5 h-5 rounded-full flex items-center justify-center border font-mono select-none ${
                                              stepActive 
                                                ? 'bg-brand-orange text-white border-brand-orange' 
                                                : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-300 dark:border-slate-700'
                                            }`}>
                                              {col.step}
                                            </span>

                                            {/* Outer Circle Ring */}
                                            <div className={`w-14 h-14 rounded-full flex items-center justify-center transition-all duration-350 shadow-sm relative ${
                                              stepCurrent 
                                                ? 'ring-4 ring-brand-orange/30 scale-105 bg-brand-orange/15 border-2 border-brand-orange-500 text-brand-orange'
                                                : stepActive 
                                                  ? 'bg-orange-500/10 border-2 border-brand-orange text-brand-orange' 
                                                  : 'bg-slate-50 dark:bg-slate-950 border-2 border-slate-200 dark:border-slate-800 text-slate-400'
                                            }`}>
                                              <ColIcon size={20} className={stepCurrent ? 'scale-110 animate-bounce mt-0.5' : ''} />
                                              
                                              {/* Tiny success checkbox */}
                                              {stepActive && !stepCurrent && (
                                                <div className="absolute -bottom-1 -right-1 bg-emerald-500 rounded-full p-0.5 border border-white dark:border-slate-900 shadow-xs">
                                                  <CheckCircle2 size={10} className="text-white" />
                                                </div>
                                              )}
                                            </div>

                                            {/* Label Text */}
                                            <p className={`text-[10px] font-extrabold max-w-[110px] mt-2.5 leading-tight ${
                                              stepCurrent 
                                                ? 'text-brand-orange' 
                                                : stepActive 
                                                  ? 'text-slate-800 dark:text-slate-100' 
                                                  : 'text-slate-400'
                                            }`}>
                                              {col.label}
                                            </p>

                                            {/* Date Banner */}
                                            <div className={`mt-2 px-2 py-0.5 rounded-lg text-[9px] font-mono leading-none ${
                                              stepDate 
                                                ? 'bg-orange-500/10 text-brand-orange border border-orange-500/20 font-bold' 
                                                : 'bg-slate-100 dark:bg-slate-850 text-slate-400'
                                            }`}>
                                              {stepDate ? formatStepDate(stepDate) : 'Not Reached'}
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-3 border-t border-slate-150 dark:border-slate-800">
                                  {/* Designated item details */}
                                  <div className="bg-white dark:bg-slate-950/40 p-4 rounded-xl border border-slate-150 dark:border-slate-850">
                                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
                                      <School size={13} className="text-brand-orange" />
                                      Designated Hardware Items List
                                    </h4>
                                    
                                    <div className="divide-y divide-slate-100 dark:divide-slate-850 max-h-56 overflow-y-auto pr-1">
                                      {record.items.map((item, idX) => (
                                        <div key={`${item.item_code}-${idX}`} className="py-2 flex items-center justify-between text-xs">
                                          <div>
                                            <p className="font-extrabold text-slate-700 dark:text-slate-200">{item.item_name}</p>
                                            <span className="text-[10px] text-slate-400 font-mono">Code: {item.item_code}</span>
                                          </div>
                                          <div className="text-right">
                                            <span className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-850 font-mono font-bold text-slate-800 dark:text-slate-200">
                                              qty: {item.quantity}
                                            </span>
                                          </div>
                                        </div>
                                      ))}
                                      {record.items.length === 0 && (
                                        <p className="text-xs p-3 text-slate-405 italic text-center">No hardware designated to school.</p>
                                      )}
                                    </div>
                                  </div>

                                  {/* School general details card */}
                                  <div className="bg-white dark:bg-slate-950/40 p-4 rounded-xl border border-slate-150 dark:border-slate-850 text-xs text-left grid grid-cols-2 gap-y-3.5 gap-x-2">
                                    <div className="col-span-2">
                                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-2.5">
                                        Partner parameters
                                      </h4>
                                    </div>
                                    <div>
                                      <span className="text-[10px] uppercase text-slate-450 font-black">Customer ID Reference</span>
                                      <p className="font-mono font-bold text-slate-800 dark:text-slate-200">{record.customer_code}</p>
                                    </div>
                                    <div>
                                      <span className="text-[10px] uppercase text-slate-450 font-black">Sales Team Force</span>
                                      <p className="font-extrabold text-slate-800 dark:text-slate-200">{record.sales_team}</p>
                                    </div>
                                    <div>
                                      <span className="text-[10px] uppercase text-slate-450 font-black">Scheduled Class Start</span>
                                      <p className="font-semibold text-slate-800 dark:text-slate-200">
                                        {record.class_opening ? formatStepDate(record.class_opening) : 'None designated'}
                                      </p>
                                    </div>
                                    <div>
                                      <span className="text-[10px] uppercase text-slate-450 font-black">Target Delivery Target</span>
                                      <p className="font-semibold text-slate-800 dark:text-slate-200">
                                        {record.target_deployment_date ? formatStepDate(record.target_deployment_date) : 'None designated'}
                                      </p>
                                    </div>
                                  </div>
                                </div>

                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                  {filteredRecords.length === 0 && (
                    <tr>
                      <td colSpan={7} className="text-center p-8 text-sm italic text-slate-400">
                        No matches found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* FORM MODAL - MONITOR NEW SCHOOL / EDIT PARAMETERS */}
      {isFormOpen && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/60 blur-xs backdrop-blur-xs">
          <div className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
            
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-155 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-wider">
                  {editingRecord ? 'Edit Monitoring Record' : 'Create Monitoring Entry'}
                </h2>
                <p className="text-xs text-slate-450 mt-0.5">Define school targets and active hardware deployment checklists</p>
              </div>
              <button 
                onClick={() => setIsFormOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-150 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            {/* Stepper Indicators */}
            <div className="bg-slate-100/40 dark:bg-slate-950/20 px-6 py-3 border-b border-slate-150 dark:border-slate-800 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 sm:gap-6 w-full animate-fade-in">
                {/* Step 1 indicator */}
                <button
                  type="button"
                  onClick={() => setFormStep(1)}
                  className={`flex-1 flex items-center gap-2 pb-1 border-b-2 text-xs font-black uppercase tracking-wider text-left transition-all ${
                    formStep === 1 
                      ? 'border-brand-orange text-brand-orange' 
                      : 'border-transparent text-slate-400 dark:text-slate-500 hover:text-slate-600'
                  }`}
                >
                  <span className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-[9px] shrink-0 ${formStep === 1 ? 'bg-brand-orange text-white' : 'bg-slate-200 dark:bg-slate-850 text-slate-500'}`}>1</span>
                  <span className="truncate">Specification</span>
                </button>

                {/* Step 2 indicator */}
                <button
                  type="button"
                  onClick={() => setFormStep(2)}
                  className={`flex-1 flex items-center gap-2 pb-1 border-b-2 text-xs font-black uppercase tracking-wider text-left transition-all ${
                    formStep === 2 
                      ? 'border-brand-orange text-brand-orange' 
                      : 'border-transparent text-slate-400 dark:text-slate-500 hover:text-slate-600'
                  }`}
                >
                  <span className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-[9px] shrink-0 ${formStep === 2 ? 'bg-brand-orange text-white' : 'bg-slate-200 dark:bg-slate-850 text-slate-500'}`}>2</span>
                  <span className="truncate">Hardware Assets</span>
                </button>

                {/* Step 3 indicator */}
                <button
                  type="button"
                  onClick={() => setFormStep(3)}
                  className={`flex-1 flex items-center gap-2 pb-1 border-b-2 text-xs font-black uppercase tracking-wider text-left transition-all ${
                    formStep === 3 
                      ? 'border-brand-orange text-brand-orange' 
                      : 'border-transparent text-slate-400 dark:text-slate-500 hover:text-slate-600'
                  }`}
                >
                  <span className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-[9px] shrink-0 ${formStep === 3 ? 'bg-brand-orange text-white' : 'bg-slate-200 dark:bg-slate-850 text-slate-500'}`}>3</span>
                  <span className="truncate">Deployment Timeline</span>
                </button>
              </div>
            </div>

            {/* Modal Form scroll container */}
            <form onSubmit={(e) => e.preventDefault()} className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-left">
              
              {/* PAGE 1: PARTNER SPECIFICATION BLOCK */}
              {formStep === 1 && (
                <div className="p-4 bg-slate-50 dark:bg-slate-950/40 border border-slate-150 dark:border-slate-850 rounded-2xl space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-150">
                  <h3 className="text-xs font-black uppercase text-slate-440 tracking-wider">SECTION 1: PARTNER SPECIFICATION</h3>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                    {/* School drop box */}
                    <div className="sm:col-span-4 flex flex-col gap-1">
                      <label className="text-[11px] font-black text-slate-400 uppercase tracking-wide">School Name</label>
                      <select
                        value={selectedSchoolName}
                        onChange={(e) => handleSchoolChange(e.target.value)}
                        required
                        className="w-full border border-slate-200 dark:border-slate-850 bg-white dark:bg-slate-900 rounded-lg p-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-orange text-slate-800 dark:text-white"
                      >
                        <option value="">-- Select School --</option>
                        {schools.map(sch => (
                          <option key={sch.id} value={sch.name}>{sch.name}</option>
                        ))}
                      </select>
                    </div>

                    {/* Program drop box */}
                    <div className="sm:col-span-3 flex flex-col gap-1">
                      <label className="text-[11px] font-black text-slate-400 uppercase tracking-wide">Program</label>
                      <select
                        value={program}
                        onChange={(e) => setProgram(e.target.value)}
                        required
                        className="w-full border border-slate-200 dark:border-slate-850 bg-white dark:bg-slate-900 rounded-lg p-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-orange text-slate-800 dark:text-white"
                      >
                        <option value="ACE">ACE</option>
                        <option value="HUB">HUB</option>
                        <option value="NGS">NGS</option>
                        <option value="TEACH">TEACH</option>
                        <option value="OTHER">OTHER</option>
                      </select>
                    </div>

                    {/* Customer code autofocus view */}
                    <div className="sm:col-span-2 flex flex-col gap-1">
                      <label className="text-[11px] font-black text-slate-400 uppercase tracking-wide opacity-80">Customer Code</label>
                      <input
                        type="text"
                        placeholder="Autofilled"
                        value={customerCode}
                        disabled
                        className="w-full border border-slate-155 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-2 text-sm text-slate-500 font-mono font-bold rounded-lg focus:outline-none"
                      />
                    </div>

                    {/* Sales team autofocus view */}
                    <div className="sm:col-span-3 flex flex-col gap-1">
                      <label className="text-[11px] font-black text-slate-400 uppercase tracking-wide opacity-80">Sales Force Team</label>
                      <input
                        type="text"
                        placeholder="Autofilled"
                        value={salesTeam}
                        disabled
                        className="w-full border border-slate-155 dark:border-slate-800 bg-slate-100 dark:bg-slate-955 p-2 text-sm text-slate-550 font-bold rounded-lg focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    {/* Class opening date picker */}
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-black text-slate-400 uppercase tracking-wide">Scheduled Class Start</label>
                      <input
                        type="date"
                        value={classOpening}
                        onChange={(e) => handleClassOpeningChange(e.target.value)}
                        className="w-full border border-slate-200 dark:border-slate-850 bg-white dark:bg-slate-900 rounded-lg p-2 text-sm focus:outline-none text-slate-800 dark:text-white"
                      />
                    </div>

                    {/* Deployment target date picker */}
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-black text-slate-400 uppercase tracking-wide">Target Deployment Date</label>
                      <input
                        type="date"
                        value={targetDeploymentDate}
                        onChange={(e) => setTargetDeploymentDate(e.target.value)}
                        className="w-full border border-slate-200 dark:border-slate-850 bg-white dark:bg-slate-900 rounded-lg p-2 text-sm focus:outline-none text-slate-800 dark:text-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* PAGE 2: DESIGNATED EQUIPMENT BLOCK */}
              {formStep === 2 && (() => {
                const selectedInv = inventory.find(i => i.item_code === selectedHardwareToAdd);
                const matchedExisting = formItems.find(item => item.item_code === selectedHardwareToAdd);
                const matchedExistingQty = matchedExisting ? matchedExisting.quantity : 0;
                const maxCanAdd = selectedInv ? Math.max(0, selectedInv.total_quantity - matchedExistingQty) : 9999;
                return (
                  <div className="p-4 bg-slate-50 dark:bg-slate-950/40 border border-slate-150 dark:border-slate-850 rounded-2xl space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-150">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-black uppercase text-slate-440 tracking-wider">SECTION 2: HARDWARE ASSETS LIST</h3>
                    </div>

                    {/* ACE / Program Quick Bundle dispatch */}
                    {activeBundles.length > 0 && (
                      <div className="p-3.5 bg-brand-orange/5 border border-brand-orange/15 rounded-xl space-y-2.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                          <div>
                            <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-brand-orange text-white">
                              {program} Program Bundles
                            </span>
                            <h4 className="text-xs font-black text-slate-800 dark:text-slate-100 mt-1">
                              Dispatch Predefined Equipment Packages
                            </h4>
                          </div>
                          <p className="text-[10.5px] font-medium text-slate-500 max-w-sm sm:text-right leading-relaxed">
                            Automate checklist creation. Capped dynamically at maximum available stocks.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {activeBundles.map((b, bIdx) => {
                            const isOutOfStock = b.items.some(item => {
                              const invItem = inventory.find(i => i.item_code === item.item_code);
                              return !invItem || invItem.total_quantity <= 0;
                            });

                            return (
                              <div 
                                key={`${b.name}-${bIdx}`} 
                                className={`p-2.5 rounded-lg flex items-center justify-between gap-3 shadow-xs transition-all border ${
                                  isOutOfStock 
                                    ? 'border-red-400 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/20 text-red-900 dark:text-red-200' 
                                    : 'bg-white dark:bg-slate-900 border-slate-150 dark:border-slate-800 text-slate-850 dark:text-slate-205 hover:border-brand-orange/30'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="text-[11.5px] font-extrabold truncate">{b.name}</p>
                                  {isOutOfStock && (
                                    <span className="text-[9px] font-black uppercase text-red-600 dark:text-red-400 block mt-0.5 tracking-wide">
                                      ⚠️ Out of Stock
                                    </span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => applyBundleBatch(b.name)}
                                  className={`px-3 py-1.5 rounded-md text-[10.5px] font-black uppercase tracking-wider transition-all whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer ${
                                    isOutOfStock
                                      ? 'bg-red-200 hover:bg-red-300 dark:bg-red-900/35 dark:hover:bg-red-900/50 text-red-800 dark:text-red-250'
                                      : 'bg-brand-orange hover:bg-brand-orange/95 text-white'
                                  }`}
                                >
                                  Add Bundle
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Select stock tool */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-8 flex flex-col gap-1">
                        <label className="text-[11px] font-black text-slate-400 uppercase tracking-wide">Available Inventory Items</label>
                        <select
                          value={selectedHardwareToAdd}
                          onChange={(e) => setSelectedHardwareToAdd(e.target.value)}
                          className="w-full border border-slate-200 dark:border-slate-850 bg-white dark:bg-slate-900 rounded-lg p-2 text-sm focus:outline-none text-slate-850 dark:text-white"
                        >
                          <option value="">-- Choose item from stock --</option>
                          {inventory.map(inv => (
                            <option key={inv.item_code} value={inv.item_code}>
                              {inv.item_name} ({inv.item_code}) -- Stock: {inv.total_quantity}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2 flex flex-col gap-1">
                        <label className="text-[11px] font-black text-slate-400 uppercase tracking-wide">Qty To Add</label>
                        <input
                          type="number"
                          min={1}
                          max={maxCanAdd}
                          value={hardwareQtyToAdd}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (selectedInv && val > maxCanAdd) {
                              setHardwareQtyToAdd(maxCanAdd);
                              showInfo('Capped Quantity', `Available addable quantity is capped at ${maxCanAdd} unit(s).`);
                            } else {
                              setHardwareQtyToAdd(Math.max(1, val));
                            }
                          }}
                          className="w-full border border-slate-200 dark:border-slate-850 bg-white dark:bg-slate-900 rounded-lg p-2 text-sm text-center font-bold focus:outline-none text-slate-800 dark:text-white"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <button
                          type="button"
                          onClick={addHardwareItem}
                          className="w-full py-2 bg-brand-orange text-white text-xs font-black uppercase tracking-wider rounded-lg hover:opacity-90 transition-all cursor-pointer text-center"
                        >
                          Add Hardware
                        </button>
                      </div>
                    </div>

                    {/* Selected Designated Items representation */}
                    <div className="border border-slate-150 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto">
                      {formItems.map((fItem, index) => (
                        <div key={`${fItem.item_code}-${index}`} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                          <div>
                            <p className="font-extrabold text-slate-800 dark:text-slate-100">{fItem.item_name}</p>
                            <span className="text-[10px] text-slate-400 font-mono">Code: {fItem.item_code}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="px-2 py-0.5 rounded-lg bg-orange-500/10 text-brand-orange font-bold font-mono">
                              qty: {fItem.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeHardwareItem(fItem.item_code)}
                              className="text-slate-400 hover:text-red-500 p-1"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      ))}
                      {formItems.length === 0 && (
                        <div className="p-4 text-center text-xs italic text-slate-410">
                          No designated equipment items specified. Add items using the selection above.
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* PAGE 3: TIMELINE STEP DATES SECTOR */}
              {formStep === 3 && (
                <div className="p-4 bg-slate-50 dark:bg-slate-950/40 border border-slate-150 dark:border-slate-850 rounded-2xl space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-150">
                  <h3 className="text-xs font-black uppercase text-slate-440 tracking-wider">SECTION 3: REALTIME DEPLOYMENT STATUS TRACK (1-7)</h3>
                  
                  {/* Sub dates grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3">
                    <p className="col-span-2 text-[10px] font-bold text-slate-450 uppercase tracking-widest leading-none mb-1.5">
                      Assign Stage Completion Dates
                    </p>
                    {STATUS_STEPS.map(st => {
                      const isAutomated = st.step === 3 || st.step === 6 || st.step === 7;
                      let automationLabel = '';
                      if (st.step === 3) automationLabel = '🤖 Auto (Item Request)';
                      if (st.step === 6) automationLabel = '🤖 Auto (DR Transit)';
                      if (st.step === 7) automationLabel = '🤖 Auto (DR Delivered)';
                      
                      return (
                        <div key={st.step} className="flex flex-col gap-1.5 bg-white dark:bg-slate-900 border border-slate-155 dark:border-slate-800 p-3 rounded-xl shadow-xs">
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-2">
                              <span className="w-5 h-5 rounded-full bg-brand-orange text-white flex items-center justify-center font-bold text-[10px] shrink-0 font-mono">
                                {st.step}
                              </span>
                              <span className="font-extrabold text-slate-700 dark:text-slate-300 text-[11.5px] leading-tight">{st.label}</span>
                            </div>
                            {isAutomated && (
                              <span className="text-[8.5px] font-semibold bg-indigo-500/10 text-indigo-500 border border-indigo-500/10 px-1.5 py-0.5 rounded">
                                {automationLabel}
                              </span>
                            )}
                          </div>
                          <input
                            type="date"
                            value={statusDates[st.step] || ''}
                            onChange={(e) => handleUpdateStepDate(st.step, e.target.value)}
                            className={`w-full bg-slate-50 dark:bg-slate-950/60 border border-slate-150 dark:border-slate-800 rounded-lg p-2 text-xs focus:outline-none focus:ring-1 focus:ring-brand-orange text-slate-800 dark:text-white ${
                              isAutomated ? 'border-dashed border-indigo-400 font-bold bg-indigo-50/10 dark:bg-indigo-950/10' : ''
                            }`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

            </form>

            {/* Modal Actions */}
            <div className="px-6 py-4 border-t border-slate-150 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between shrink-0">
              <div>
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-slate-100 dark:hover:bg-slate-900 transition-all cursor-pointer"
                >
                  Discard
                </button>
              </div>

              <div className="flex items-center gap-2">
                {formStep > 1 && (
                  <button
                    type="button"
                    onClick={() => setFormStep(prev => prev - 1)}
                    className="px-4 py-2 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-slate-100 dark:hover:bg-slate-805 transition-all cursor-pointer"
                  >
                    Back
                  </button>
                )}

                {formStep < 3 ? (
                  <button
                    type="button"
                    onClick={() => setFormStep(prev => prev + 1)}
                    className="px-4 py-2 bg-slate-800 text-white rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-slate-750 hover:opacity-90 transition-all cursor-pointer"
                  >
                    Next Step
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSaveRecord}
                    disabled={saving}
                    className="px-5 py-2 bg-brand-orange text-white rounded-xl text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="animate-spin" size={13} />
                        Saving...
                      </>
                    ) : 'Persist and Monitor'}
                  </button>
                )}
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};

export default SchoolMonitoring;
