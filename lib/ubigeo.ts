'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export type UbigeoLevel = 'departamento' | 'provincia' | 'distrito';

export type UbigeoOption = {
  level: UbigeoLevel;
  id: string;
  name: string;
  path: string;
  departmentId: string;
  provinceId?: string;
  searchText: string;
};

export type DistrictMeta = {
  id: string;
  name: string;
  departmentId: string;
  provinceId: string;
  departmentName: string;
  provinceName: string;
  path: string;
};

export function normalizarTexto(value: string) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function toSearchText(parts: Array<string | null | undefined>) {
  return normalizarTexto(parts.filter(Boolean).join(' '));
}

export function useUbigeo() {
  const supabase = useMemo(() => createClient(), []);
  const [options, setOptions] = useState<UbigeoOption[]>([]);
  const [districtById, setDistrictById] = useState<Map<string, DistrictMeta>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function cargar() {
      setLoading(true);
      setError('');

      try {
        const [depsRes, provsRes] = await Promise.all([
          supabase.from('departamentos').select('id, name').order('name'),
          supabase.from('provincias').select('id, name, department_id').order('name'),
        ]);

        if (depsRes.error) throw depsRes.error;
        if (provsRes.error) throw provsRes.error;

        const distritos: Array<{
          id: string;
          name: string;
          province_id: string | null;
          department_id: string | null;
        }> = [];

        const pageSize = 1000;
        let from = 0;

        while (true) {
          const { data, error: distError } = await supabase
            .from('distritos')
            .select('id, name, province_id, department_id')
            .order('name')
            .range(from, from + pageSize - 1);

          if (distError) throw distError;

          const page = data || [];
          distritos.push(...page);

          if (page.length < pageSize) break;
          from += pageSize;
        }

        if (!active) return;

        const depMap = new Map(
          (depsRes.data || []).map((dep: any) => [String(dep.id), String(dep.name)])
        );
        const provMap = new Map(
          (provsRes.data || []).map((prov: any) => [
            String(prov.id),
            {
              name: String(prov.name),
              departmentId: String(prov.department_id || ''),
            },
          ])
        );

        const nextOptions: UbigeoOption[] = [];
        const nextDistrictMap = new Map<string, DistrictMeta>();

        for (const dep of depsRes.data || []) {
          const departmentId = String(dep.id);
          const departmentName = String(dep.name);
          nextOptions.push({
            level: 'departamento',
            id: departmentId,
            name: departmentName,
            path: departmentName,
            departmentId,
            searchText: toSearchText([departmentName]),
          });
        }

        for (const prov of provsRes.data || []) {
          const provinceId = String(prov.id);
          const departmentId = String(prov.department_id || '');
          const provinceName = String(prov.name);
          const departmentName = depMap.get(departmentId) || '';
          nextOptions.push({
            level: 'provincia',
            id: provinceId,
            name: provinceName,
            path: `${provinceName} - ${departmentName}`,
            departmentId,
            provinceId,
            searchText: toSearchText([provinceName, departmentName]),
          });
        }

        for (const dist of distritos) {
          const provinceId = String(dist.province_id || '');
          const province = provMap.get(provinceId);
          const departmentId = String(dist.department_id || province?.departmentId || '');
          const departmentName = depMap.get(departmentId) || '';
          const provinceName = province?.name || '';
          const districtName = String(dist.name);
          const path = [districtName, provinceName, departmentName].filter(Boolean).join(' - ');

          nextOptions.push({
            level: 'distrito',
            id: String(dist.id),
            name: districtName,
            path,
            departmentId,
            provinceId,
            searchText: toSearchText([districtName, provinceName, departmentName]),
          });

          nextDistrictMap.set(String(dist.id), {
            id: String(dist.id),
            name: districtName,
            departmentId,
            provinceId,
            departmentName,
            provinceName,
            path,
          });
        }

        nextOptions.sort((a, b) => {
          if (a.level !== b.level) {
            const order: Record<UbigeoLevel, number> = {
              departamento: 0,
              provincia: 1,
              distrito: 2,
            };
            return order[a.level] - order[b.level];
          }
          return a.path.localeCompare(b.path, 'es');
        });

        setOptions(nextOptions);
        setDistrictById(nextDistrictMap);
      } catch (err: any) {
        if (active) setError(err?.message || 'No se pudieron cargar las ubicaciones.');
      } finally {
        if (active) setLoading(false);
      }
    }

    cargar();

    return () => {
      active = false;
    };
  }, [supabase]);

  return { options, districtById, loading, error };
}
