'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Globe,
  GraduationCap,
  MapPin,
  RotateCcw,
} from 'lucide-react';
import { INDIA_STATES_AND_UTS } from '@/data/india-directory';
import {
  SearchableGlassSelect,
  type SearchableOption,
} from '@/components/ui/SearchableGlassSelect';
import type { UniversityOption } from '@/lib/universities';
import type { StateOption } from '@/types/auth';

export const COLLEGE_NAME_DISCLAIMER =
  "Please enter your college's correct and complete official name. Make sure the spelling is accurate because this information will be used to personalize your college network and resources.";

interface CollegeLookupItem {
  id: string;
  code: string;
  name: string;
  shortName: string;
  city: string;
  state: string;
  universityId?: string | null;
  collegeType?: string;
}

interface StateLookupResult {
  key: string;
  cities: string[];
  universities: UniversityOption[];
  citiesError: string | null;
  univError: string | null;
}

interface CollegeLookupResult {
  key: string;
  colleges: CollegeLookupItem[];
  error: string | null;
}

interface NationwideCollegeSelectorProps {
  universities?: UniversityOption[];
  states?: StateOption[];
  stateName: string;
  cityName: string;
  selectedUniversityId: string;
  selectedCollegeId?: string;
  collegeName: string;
  onChangeState: (state: string) => void;
  onChangeCity: (city: string) => void;
  onSelectUniversity: (universityId: string, university: UniversityOption | null) => void;
  onSelectCollege?: (collegeId: string, collegeName: string) => void;
  onChangeCollegeName: (value: string) => void;
  universityError?: string;
  collegeNameError?: string;
  stateError?: string;
  cityError?: string;
}

/**
 * Dynamic cascading selector:
 *   State / UT -> City / Town -> University -> College (strictly filtered by City + University)
 *
 * Resets dependent selections whenever a parent changes so stale values can never remain saved.
 * Supports "Other / Not Listed" manual entry for both colleges and unlisted towns.
 */
export function NationwideCollegeSelector({
  universities: initialUniversities = [],
  states,
  stateName,
  cityName,
  selectedUniversityId,
  selectedCollegeId = '',
  collegeName,
  onChangeState,
  onChangeCity,
  onSelectUniversity,
  onSelectCollege,
  onChangeCollegeName,
  universityError,
  collegeNameError,
  stateError,
  cityError,
}: NationwideCollegeSelectorProps) {
  const [customCityMode, setCustomCityMode] = useState(false);
  const [customCollegeMode, setCustomCollegeMode] = useState(false);

  const [cityRetryTick, setCityRetryTick] = useState(0);
  const [collegeRetryTick, setCollegeRetryTick] = useState(0);

  const [stateData, setStateData] = useState<StateLookupResult>({
    key: '',
    cities: [],
    universities: [],
    citiesError: null,
    univError: null,
  });

  const [collegeData, setCollegeData] = useState<CollegeLookupResult>({
    key: '',
    colleges: [],
    error: null,
  });

  const trimmedState = stateName.trim();
  const trimmedCity = cityName.trim();
  const trimmedUnivId = selectedUniversityId.trim();
  const stateRequestKey = trimmedState ? `${trimmedState}|${cityRetryTick}` : '';
  const collegeRequestKey =
    trimmedState && trimmedCity && trimmedUnivId
      ? `${trimmedState}|${trimmedCity}|${trimmedUnivId}|${collegeRetryTick}`
      : '';

  const stateOptions = useMemo<SearchableOption[]>(() => {
    const src =
      states && states.length > 0
        ? states
        : INDIA_STATES_AND_UTS.map((s) => ({ code: s.code, name: s.name, isUt: s.isUt }));
    return src.map((s) => ({
      value: s.name,
      label: s.name,
      badge: s.isUt ? 'UT' : undefined,
      sublabel: s.isUt ? 'Union Territory' : 'State of India',
      searchText: `${s.name} ${s.code} ${s.isUt ? 'union territory ut' : 'state'}`,
    }));
  }, [states]);

  // Fetch dynamic cities & universities strictly for the selected state
  useEffect(() => {
    if (!stateRequestKey || !trimmedState) return;

    const controller = new AbortController();

    Promise.all([
      fetch(`/api/locations/cities?state=${encodeURIComponent(trimmedState)}`, {
        signal: controller.signal,
      }).then(async (res) => {
        if (!res.ok) throw new Error('Unable to load cities for this state.');
        return (await res.json()) as { cities?: string[] };
      }),
      fetch(`/api/universities?state=${encodeURIComponent(trimmedState)}`, {
        signal: controller.signal,
      }).then(async (res) => {
        if (!res.ok) throw new Error('Unable to load universities for this state.');
        return (await res.json()) as { universities?: UniversityOption[] };
      }),
    ])
      .then(([citiesJson, univJson]) => {
        if (controller.signal.aborted) return;
        setStateData({
          key: stateRequestKey,
          cities: Array.isArray(citiesJson.cities) ? citiesJson.cities : [],
          universities: Array.isArray(univJson.universities) ? univJson.universities : [],
          citiesError: null,
          univError: null,
        });
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setStateData({
          key: stateRequestKey,
          cities: [],
          universities: initialUniversities.filter(
            (u) => u.stateName.toLowerCase() === trimmedState.toLowerCase(),
          ),
          citiesError: 'Could not load cities right now. Please retry.',
          univError: 'Could not load universities right now. Please retry.',
        });
      });

    return () => controller.abort();
  }, [stateRequestKey, trimmedState, initialUniversities]);

  // Fetch colleges strictly affiliated with selected University AND located in selected City
  useEffect(() => {
    if (!collegeRequestKey || !trimmedState || !trimmedCity || !trimmedUnivId) return;

    const controller = new AbortController();

    fetch(
      `/api/colleges?state=${encodeURIComponent(trimmedState)}&city=${encodeURIComponent(trimmedCity)}&universityId=${encodeURIComponent(trimmedUnivId)}&includeBranches=false`,
      { signal: controller.signal },
    )
      .then(async (res) => {
        const json = (await res.json()) as { colleges?: CollegeLookupItem[]; error?: string };
        if (!res.ok) throw new Error(json.error || 'Unable to load colleges.');
        return json;
      })
      .then((json) => {
        if (controller.signal.aborted) return;
        setCollegeData({
          key: collegeRequestKey,
          colleges: Array.isArray(json.colleges) ? json.colleges : [],
          error: null,
        });
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setCollegeData({
          key: collegeRequestKey,
          colleges: [],
          error: 'Could not load matching colleges right now. Please retry or enter manually.',
        });
      });

    return () => controller.abort();
  }, [collegeRequestKey, trimmedState, trimmedCity, trimmedUnivId]);

  // Derived view state keyed cleanly to active parent selections (prevents stale leaks)
  const stateLoaded = Boolean(stateRequestKey && stateData.key === stateRequestKey);
  const citiesLoading = Boolean(stateRequestKey && !stateLoaded);
  const univLoading = citiesLoading;
  const cities = useMemo(
    () => (stateLoaded ? stateData.cities : []),
    [stateLoaded, stateData.cities],
  );
  const stateUniversities = useMemo(
    () => (stateLoaded ? stateData.universities : []),
    [stateLoaded, stateData.universities],
  );
  const citiesError = stateLoaded ? stateData.citiesError : null;
  const univError = stateLoaded ? stateData.univError : null;

  const collegeLoaded = Boolean(collegeRequestKey && collegeData.key === collegeRequestKey);
  const collegesLoading = Boolean(collegeRequestKey && !collegeLoaded);
  const colleges = useMemo(
    () => (collegeLoaded ? collegeData.colleges : []),
    [collegeLoaded, collegeData.colleges],
  );
  const collegesError = collegeLoaded ? collegeData.error : null;

  const cityOptions = useMemo<SearchableOption[]>(
    () =>
      cities.map((c) => ({
        value: c,
        label: c,
        sublabel: stateName ? `${stateName}` : undefined,
      })),
    [cities, stateName],
  );

  const universityOptions = useMemo<SearchableOption[]>(
    () =>
      stateUniversities.map((u) => ({
        value: u.id,
        label: u.name,
        badge: u.shortName || undefined,
        sublabel: `${u.category}${u.cityName ? ` · ${u.cityName}` : ''}, ${u.stateName}`,
        searchText: `${u.name} ${u.shortName} ${u.cityName} ${u.stateName} ${u.category}`,
      })),
    [stateUniversities],
  );

  const collegeOptions = useMemo<SearchableOption[]>(
    () =>
      colleges.map((c) => ({
        value: c.id,
        label: c.name,
        badge: c.shortName && c.shortName !== c.name ? c.shortName : undefined,
        sublabel: `${c.collegeType || 'Engineering Institute'} · ${c.city}, ${c.state}`,
        searchText: `${c.name} ${c.shortName} ${c.code} ${c.city} ${c.collegeType || ''}`,
      })),
    [colleges],
  );

  const handleStateChange = (nextState: string) => {
    if (nextState === stateName) return;
    onChangeState(nextState);
    // Cascade reset: changing State resets City, University, and College
    onChangeCity('');
    onSelectUniversity('', null);
    onSelectCollege?.('', '');
    onChangeCollegeName('');
    setCustomCityMode(false);
    setCustomCollegeMode(false);
  };

  const handleCityChange = (nextCity: string) => {
    if (nextCity === cityName) return;
    onChangeCity(nextCity);
    // Cascade reset: changing City resets College
    onSelectCollege?.('', '');
    onChangeCollegeName('');
    setCustomCollegeMode(false);
  };

  const handleUniversityChange = (nextUnivId: string) => {
    if (nextUnivId === selectedUniversityId) return;
    const matched = stateUniversities.find((u) => u.id === nextUnivId) ?? null;
    onSelectUniversity(nextUnivId, matched);
    // Cascade reset: changing University resets College
    onSelectCollege?.('', '');
    onChangeCollegeName('');
    setCustomCollegeMode(false);
  };

  const handleCollegeChange = (nextCollegeId: string, option: SearchableOption | null) => {
    if (!nextCollegeId) {
      onSelectCollege?.('', '');
      onChangeCollegeName('');
      return;
    }
    const matched = colleges.find((c) => c.id === nextCollegeId);
    const officialName = matched?.name ?? option?.label ?? '';
    onSelectCollege?.(nextCollegeId, officialName);
    onChangeCollegeName(officialName);
    setCustomCollegeMode(false);
  };

  const readyForColleges = Boolean(trimmedState && trimmedCity && trimmedUnivId);

  const inputClass = 'liquid-input mt-1.5 h-11 w-full px-3.5 text-sm';

  return (
    <div className="space-y-4">
      {/* Row 1: Country + State/UT + City/Town */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label className="block text-xs font-semibold text-[var(--text-primary)]">Country</label>
          <div className="liquid-input mt-1.5 flex h-11 items-center gap-2 px-3.5 text-sm text-[var(--text-secondary)]">
            <Globe className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            <span>India</span>
          </div>
        </div>

        <SearchableGlassSelect
          id="reg-state"
          label="State / Union Territory"
          placeholder="Search & select state / UT..."
          searchPlaceholder="Type state or UT name..."
          options={stateOptions}
          value={stateName}
          onChange={handleStateChange}
          emptyText="No matching Indian state or UT found."
          error={stateError}
        />

        {customCityMode ? (
          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="reg-city-custom"
                className="block text-xs font-semibold text-[var(--text-primary)]"
              >
                City / Town
              </label>
              <button
                type="button"
                onClick={() => {
                  setCustomCityMode(false);
                  handleCityChange('');
                }}
                className="text-[11px] font-medium text-[var(--accent)] hover:underline"
              >
                Back to list
              </button>
            </div>
            <input
              id="reg-city-custom"
              type="text"
              value={cityName}
              onChange={(e) => handleCityChange(e.target.value)}
              placeholder="Enter your city or town"
              className={inputClass}
            />
            {cityError && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{cityError}</p>
            )}
          </div>
        ) : (
          <SearchableGlassSelect
            id="reg-city"
            label="City / Town"
            placeholder="Search & select city..."
            searchPlaceholder={stateName ? `Search cities in ${stateName}...` : 'Select a state first'}
            options={cityOptions}
            value={cityName}
            onChange={(val) => handleCityChange(val)}
            disabled={!stateName}
            disabledHint="Select state first"
            loading={citiesLoading}
            loadingText="Loading cities..."
            emptyText={
              stateName
                ? `No city matched in ${stateName}. Use "Other / Enter city manually" below.`
                : 'Select a state first.'
            }
            icon={<MapPin className="h-4 w-4" aria-hidden="true" />}
            error={cityError}
            rightMeta={
              stateName && !citiesLoading ? (
                <span className="font-mono text-[10px] text-[var(--text-muted)]">
                  {cities.length} cities
                </span>
              ) : undefined
            }
            footerAction={
              stateName
                ? {
                    label: 'Other / Enter city manually',
                    description: 'Type your town or district if it is not listed above.',
                    onClick: () => {
                      setCustomCityMode(true);
                      handleCityChange('');
                    },
                  }
                : undefined
            }
          />
        )}
      </div>

      {citiesError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300"
        >
          <span className="flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{citiesError}</span>
          </span>
          <button
            type="button"
            onClick={() => setCityRetryTick((n) => n + 1)}
            className="inline-flex items-center gap-1 font-semibold underline"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Row 2: Dynamic State-Scoped University Selector */}
      <SearchableGlassSelect
        id="university-trigger"
        label="Select University"
        placeholder="Search & select university (RGPV, DAVV, VTU, AKTU...)"
        searchPlaceholder={
          stateName
            ? `Search universities in ${stateName}...`
            : 'Select a state first'
        }
        options={universityOptions}
        value={selectedUniversityId}
        onChange={(val) => handleUniversityChange(val)}
        disabled={!stateName}
        disabledHint="Select state first to load universities"
        loading={univLoading}
        loadingText="Loading universities..."
        emptyText={
          stateName
            ? `No matching university found in ${stateName}.`
            : 'Select a state first.'
        }
        icon={<GraduationCap className="h-4 w-4" aria-hidden="true" />}
        error={universityError || univError || undefined}
        rightMeta={
          stateName && !univLoading ? (
            <span className="font-mono text-[10px] text-[var(--text-muted)]">
              {stateUniversities.length} in {stateName}
            </span>
          ) : undefined
        }
      />

      {/* Row 3: Dynamic City + University Affiliated College Selector (with Other / Not Listed fallback) */}
      {!customCollegeMode ? (
        <div className="space-y-2">
          <SearchableGlassSelect
            id="college-trigger"
            label="Select College"
            placeholder="Search & select your affiliated college..."
            searchPlaceholder={
              readyForColleges
                ? `Search colleges in ${cityName}...`
                : 'Select state, city, and university first'
            }
            options={collegeOptions}
            value={selectedCollegeId}
            onChange={handleCollegeChange}
            disabled={!readyForColleges}
            disabledHint="Select state, city & university first"
            loading={collegesLoading}
            loadingText="Finding matching colleges..."
            emptyText={
              readyForColleges
                ? 'College not found for this city and university. Select "Other / Not Listed" below to enter your official college name.'
                : 'Select state, city, and university first.'
            }
            icon={<Building2 className="h-4 w-4" aria-hidden="true" />}
            error={collegeNameError}
            rightMeta={
              readyForColleges && !collegesLoading ? (
                <span className="font-mono text-[10px] text-[var(--text-muted)]">
                  {colleges.length} found in {cityName}
                </span>
              ) : undefined
            }
            footerAction={
              readyForColleges
                ? {
                    label: 'Other / Not Listed',
                    description: 'Enter your official college name manually.',
                    onClick: () => {
                      setCustomCollegeMode(true);
                      onSelectCollege?.('', '');
                      onChangeCollegeName('');
                    },
                  }
                : undefined
            }
          />

          {collegesError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300"
            >
              <span>{collegesError}</span>
              <button
                type="button"
                onClick={() => setCollegeRetryTick((n) => n + 1)}
                className="inline-flex items-center gap-1 font-semibold underline"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {readyForColleges && !collegesLoading && !collegesError && colleges.length === 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
              <span>
                College not found for <strong className="text-[var(--text-primary)]">{cityName}</strong> under the selected university.
              </span>
              <button
                type="button"
                onClick={() => {
                  setCustomCollegeMode(true);
                  onSelectCollege?.('', '');
                  onChangeCollegeName('');
                }}
                className="font-semibold text-[var(--accent)] hover:underline"
              >
                Other / Not Listed
              </button>
            </div>
          )}

          {readyForColleges && !collegesLoading && colleges.length > 0 && !selectedCollegeId && (
            <p className="text-[11px] text-[var(--text-secondary)]">
              Showing colleges affiliated with your selected university in{' '}
              <span className="font-medium text-[var(--text-primary)]">{cityName}</span>. Not
              listed?{' '}
              <button
                type="button"
                onClick={() => {
                  setCustomCollegeMode(true);
                  onSelectCollege?.('', '');
                  onChangeCollegeName('');
                }}
                className="font-semibold text-[var(--accent)] hover:underline"
              >
                Select Other / Not Listed
              </button>
              .
            </p>
          )}
        </div>
      ) : (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="manual-college-name"
              className="block text-xs font-semibold text-[var(--text-primary)]"
            >
              Enter Your College Name (Other / Not Listed)
            </label>
            <button
              type="button"
              onClick={() => {
                setCustomCollegeMode(false);
                onSelectCollege?.('', '');
                onChangeCollegeName('');
              }}
              className="text-[11px] font-medium text-[var(--accent)] hover:underline"
            >
              Back to college list
            </button>
          </div>
          <div className="relative">
            <Building2
              className="pointer-events-none absolute top-[56%] left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              id="manual-college-name"
              type="text"
              autoComplete="organization"
              value={collegeName}
              onChange={(e) => {
                onSelectCollege?.('', e.target.value);
                onChangeCollegeName(e.target.value);
              }}
              placeholder="e.g. Shri G. S. Institute of Technology and Science"
              className={`${inputClass} pl-10`}
            />
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
            {COLLEGE_NAME_DISCLAIMER}
          </p>
          {collegeNameError && (
            <p className="mt-1 text-xs text-red-600 dark:text-red-400">{collegeNameError}</p>
          )}
        </div>
      )}
    </div>
  );
}
