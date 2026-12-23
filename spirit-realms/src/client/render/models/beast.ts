import * as THREE from 'three';
import type { CreateBeast } from '../../contract';
import { mustSpecies } from '../../../shared/data';
/** 占位：待灵兽建模模块替换（可拆分到 models/beast/*） */
export const createBeast: CreateBeast = (sp, o) => { const d = mustSpecies(sp), h = d.body.size * (o?.scale ?? 1); const root = new THREE.Group(), m = new THREE.Mesh(new THREE.SphereGeometry(h / 2, 12, 8), new THREE.MeshLambertMaterial({ color: d.body.colors.main })); m.position.y = h / 2; root.add(m); return { sp, root, height: h, radius: h / 2, update() {}, dispose() { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }; };
