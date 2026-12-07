import React, { useState, useRef, useEffect } from 'react';
import { Search, User, UserPlus } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { useLanguage } from '../../context/LanguageContext';

interface MemberSearchSelectProps {
  value: string;
  onChange: (name: string, id: string) => void;
  placeholder?: string;
  className?: string;
  allowFreeText?: boolean;
  name?: string;
  /**
   * Wave 1 (Tally Alt+C pattern): create-on-the-fly. When provided and
   * the typed name matches no member exactly, the dropdown offers an
   * "Add … as a new member" row; the CALLER mints the real record
   * (this component owns no write). Without it, the typed name stays
   * free text, exactly as before.
   */
  onCreateNew?: (name: string) => void;
}

export const MemberSearchSelect: React.FC<MemberSearchSelectProps> = ({
  name,
  value,
  onChange,
  placeholder = "Search member...",
  className = "",
  allowFreeText = true,
  onCreateNew
}) => {
  const { devotees } = useData();
  const { t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState(value);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSearchTerm(value);
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        if (allowFreeText && searchTerm !== value) {
          onChange(searchTerm, ''); // Update to whatever was typed
        }
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [wrapperRef, searchTerm, value, onChange, allowFreeText]);

  const safeSearchTerm = searchTerm || '';
  const filteredDevotees = devotees.filter(d => {
    const nameMatch = (d.fullName || '').toLowerCase().includes(safeSearchTerm.toLowerCase());
    const phoneMatch = (d.phone || '').includes(safeSearchTerm);
    const gotraMatch = (d.gotra || '').toLowerCase().includes(safeSearchTerm.toLowerCase());
    return nameMatch || phoneMatch || gotraMatch;
  });

  // Create-on-the-fly offer: only for a real typed name with no exact
  // member match (a partial match must never shadow the person being
  // added, and an exact match must never mint a duplicate).
  const trimmedTerm = safeSearchTerm.trim();
  const hasExactMatch = devotees.some(
    (d) => (d.fullName || '').trim().toLowerCase() === trimmedTerm.toLowerCase()
  );
  const showCreateRow = !!onCreateNew && trimmedTerm.length > 0 && !hasExactMatch;

  return (
    <div className={`relative ${className}`} ref={wrapperRef}>
      {name && <input type="hidden" name={name} value={searchTerm} />}
      <div className="relative">
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            setIsOpen(true);
            if (allowFreeText) {
              onChange(e.target.value, '');
            }
          }}
          onFocus={() => setIsOpen(true)}
          placeholder={placeholder}
          className="w-full bg-white border border-stone-300 rounded-xl px-3 py-2 text-xs text-temple-800 focus:outline-none focus:border-saffron-500"
        />
        <Search className="absolute right-3 top-2.5 w-3.5 h-3.5 text-temple-500" />
      </div>
      
      {isOpen && (searchTerm || devotees.length > 0) && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-temple-200 rounded-xl shadow-xl max-h-48 overflow-y-auto">
          {showCreateRow && (
            <div className="p-1 border-b border-temple-100">
              <button
                type="button"
                onClick={() => {
                  onCreateNew!(trimmedTerm);
                  setSearchTerm(trimmedTerm);
                  setIsOpen(false);
                }}
                className="w-full text-left px-3 py-2 rounded-lg hover:bg-saffron-50 flex items-center gap-2"
              >
                <div className="w-6 h-6 rounded-full bg-saffron-500/20 text-saffron-600 flex items-center justify-center shrink-0">
                  <UserPlus className="w-3 h-3" />
                </div>
                <p className="text-xs font-bold text-saffron-800 truncate">
                  {t('surfaces.common.addNewMember').replace('{name}', trimmedTerm)}
                </p>
              </button>
            </div>
          )}
          {filteredDevotees.length > 0 ? (
            <div className="p-1">
              {filteredDevotees.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setSearchTerm(d.fullName);
                    onChange(d.fullName, d.id);
                    setIsOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-temple-100 flex items-center gap-2"
                >
                  <div className="w-6 h-6 rounded-full bg-saffron-500/20 text-saffron-500 flex items-center justify-center shrink-0">
                    <User className="w-3 h-3" />
                  </div>
                  <div className="flex-1 truncate">
                    <p className="text-xs font-bold text-temple-900">{d.fullName}</p>
                    <p className="text-[10px] text-temple-500">{d.phone} {d.gotra ? `• ${d.gotra}` : ''}</p>
                  </div>
                </button>
              ))}
            </div>
          ) : showCreateRow ? null : (
            <div className="p-3 text-xs text-temple-500 text-center">
              {allowFreeText ? 'Will be saved as new name' : 'No members found'}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
