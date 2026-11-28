import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, FlatList, Modal, TextInput, Alert, ActivityIndicator, ScrollView, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Picker } from '@react-native-picker/picker';
import { variationTypeService, categoryService } from '../../src/services/api';
import { ScreenHelpButton } from '../../src/components/ScreenHelpButton';

interface CategoriaOpt { id: string; nome: string }
interface VariationTypeRec {
  id: number;
  nome: string;
  maxOpcoes: number;
  regraPreco: 'mais_caro'|'media'|'fixo';
  precoFixo?: number | null;
  categoriasIds?: number[];
}

export default function VariationTypesScreen() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 680;

  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<VariationTypeRec[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<VariationTypeRec | null>(null);
  const [nome, setNome] = useState('');
  const [regraPreco, setRegraPreco] = useState<'mais_caro'|'media'|'fixo'>('mais_caro');
  const [maxOpcoes, setMaxOpcoes] = useState('2');
  const [precoFixo, setPrecoFixo] = useState('');
  const [categorias, setCategorias] = useState<CategoriaOpt[]>([]);
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  const [selectedFilterCat, setSelectedFilterCat] = useState<string>('');
  const [searchText, setSearchText] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const r = await variationTypeService.list();
      const arr = Array.isArray(r?.data) ? r.data : [];
      setItems(arr as any);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  const loadCats = async () => {
    try {
      const c = await categoryService.getAll();
      const list = Array.isArray(c) ? c : (Array.isArray((c as any)?.data) ? (c as any).data : []);
      setCategorias(list.map((x: any) => ({ id: String(x.id ?? x._id), nome: x.nome })));
    } catch {
      setCategorias([]);
    }
  };

  useEffect(() => { loadAll(); loadCats(); }, []);

  const filteredItems = useMemo(() => {
    let arr = items;
    if (searchText.trim()) {
      const q = searchText.toLowerCase();
      arr = arr.filter((it) => String(it.nome || '').toLowerCase().includes(q));
    }
    if (!selectedFilterCat) return arr;
    const cid = Number(selectedFilterCat);
    return arr.filter((it) => {
      const ids = Array.isArray(it.categoriasIds) ? it.categoriasIds : [];
      if (ids.length === 0) return true;
      return ids.includes(cid);
    });
  }, [items, selectedFilterCat, searchText]);

  const catName = (id: number) => {
    const c = categorias.find((x) => String(x.id) === String(id));
    return c?.nome || `Cat #${id}`;
  };

  const allCount = useMemo(() => items.length, [items]);
  const countForCat = (idStr: string) => {
    const cid = Number(idStr);
    let count = 0;
    for (const it of items) {
      const ids = Array.isArray(it.categoriasIds) ? it.categoriasIds : [];
      if (ids.length === 0 || ids.includes(cid)) count++;
    }
    return count;
  };

  const categoriesWithItems = useMemo(() => {
    return categorias.filter((c) => countForCat(c.id) > 0);
  }, [categorias, items]);

  const resetForm = () => {
    setEditing(null);
    setNome('');
    setRegraPreco('mais_caro');
    setMaxOpcoes('2');
    setPrecoFixo('');
    setSelectedCats([]);
  };

  const openCreate = () => { resetForm(); setModalVisible(true); };
  const openEdit = (rec: VariationTypeRec) => {
    setEditing(rec);
    setNome(String(rec.nome || ''));
    setRegraPreco(rec.regraPreco || 'mais_caro');
    setMaxOpcoes(String(rec.maxOpcoes || 1));
    setPrecoFixo(rec.precoFixo != null ? String(rec.precoFixo) : '');
    setSelectedCats((rec.categoriasIds || []).map((n) => String(n)));
    setModalVisible(true);
  };

  const handleToggleCat = (id: string) => {
    setSelectedCats((prev) => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const handleSave = async () => {
    const payload: any = {
      nome: nome.trim(),
      maxOpcoes: parseInt(maxOpcoes) || 1,
      regraPreco,
      categoriasIds: selectedCats.map((id) => Number(id)).filter((n) => Number.isInteger(n) && n > 0),
    };
    if (regraPreco === 'fixo') payload.precoFixo = parseFloat(precoFixo || '0') || 0;
    try {
      if (editing) {
        await variationTypeService.update(editing.id, payload);
        Alert.alert('Sucesso', 'Tipo de variação atualizado com sucesso');
      } else {
        await variationTypeService.create(payload);
        Alert.alert('Sucesso', 'Tipo de variação criado com sucesso');
      }
      setModalVisible(false);
      await loadAll();
    } catch (e: any) {
      Alert.alert('Erro', 'Não foi possível salvar o tipo de variação');
    }
  };

  const handleDelete = async (rec: VariationTypeRec) => {
    Alert.alert('Confirmar', 'Deseja excluir este tipo de variação?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Excluir', style: 'destructive', onPress: async () => {
        try {
          await variationTypeService.delete(rec.id);
          Alert.alert('Sucesso', 'Tipo de variação excluído com sucesso');
          await loadAll();
        } catch {
          Alert.alert('Erro', 'Não foi possível excluir');
        }
      } }
    ]);
  };

  const renderItem = ({ item }: { item: VariationTypeRec }) => (
    <View style={styles.itemRow}>
      <View style={styles.itemInfo}>
        <Text style={styles.itemTitle}>{item.nome}</Text>
        <Text style={styles.itemSub}>
          Regra: {item.regraPreco} • Máx: {item.maxOpcoes}
          {item.regraPreco === 'fixo' && item.precoFixo != null ? ` • Fixo: R$ ${(Number(item.precoFixo)||0).toFixed(2)}` : ''}
        </Text>
        {!!item.categoriasIds && item.categoriasIds.length > 0 && (
          <View style={styles.chips}>
            {item.categoriasIds.map((cid) => (
              <View key={cid} style={styles.chip}>
                <Text style={styles.chipText}>{catName(cid)}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
      <View style={styles.itemActions}>
        <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#2563EB' }]} onPress={() => openEdit(item)} hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}>
          <Ionicons name="pencil" size={16} color="#fff" />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#EF4444' }]} onPress={() => handleDelete(item)} hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}>
          <Ionicons name="trash" size={16} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );

  const canSave = useMemo(() => {
    if (!nome.trim()) return false;
    const m = parseInt(maxOpcoes) || 0;
    if (m <= 0) return false;
    if (regraPreco === 'fixo' && (!precoFixo || isNaN(parseFloat(precoFixo)))) return false;
    return true;
  }, [nome, maxOpcoes, regraPreco, precoFixo]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerInner}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="arrow-back" size={22} color="#2563EB" />
          </TouchableOpacity>
          <Text style={styles.title}>Tipos de Variação</Text>
          <ScreenHelpButton topicId="cad-tipos-variacoes" style={{ marginRight: 10 }} />
          <TouchableOpacity style={styles.createBtn} onPress={openCreate}>
            <Ionicons name="add" size={18} color="#fff" />
            <Text style={styles.createText}>Adicionar</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.mainContainer}>
        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color="#2563EB" />
            <Text style={styles.loadingText}>Carregando...</Text>
          </View>
        ) : (
          <>
            <View style={styles.searchBar}>
              <Ionicons name="search" size={18} color="#64748B" />
              <TextInput
                style={styles.searchInput}
                placeholder="Buscar tipo de variação..."
                value={searchText}
                onChangeText={setSearchText}
                placeholderTextColor="#94A3B8"
              />
              {searchText.trim().length > 0 && (
                <TouchableOpacity onPress={() => setSearchText('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Ionicons name="close-circle" size={18} color="#94A3B8" />
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.filtersBarWrapper}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filtersContent}
              >
                <TouchableOpacity
                  onPress={() => setSelectedFilterCat('')}
                  style={[styles.filterChip, !selectedFilterCat && styles.filterChipActive]}
                >
                  <Text style={[styles.filterChipText, !selectedFilterCat && styles.filterChipTextActive]}>
                    Todas ({allCount})
                  </Text>
                </TouchableOpacity>
                {categoriesWithItems.map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    onPress={() => setSelectedFilterCat(c.id)}
                    style={[styles.filterChip, selectedFilterCat === c.id && styles.filterChipActive]}
                  >
                    <Text style={[styles.filterChipText, selectedFilterCat === c.id && styles.filterChipTextActive]}>
                      {c.nome} ({countForCat(c.id)})
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            <FlatList
              key={isDesktop ? 'grid' : 'list'}
              data={filteredItems}
              renderItem={renderItem}
              keyExtractor={(it) => String(it.id)}
              numColumns={isDesktop ? 2 : 1}
              columnWrapperStyle={isDesktop ? styles.columnWrapper : undefined}
              contentContainerStyle={styles.list}
              ListEmptyComponent={
                <View style={styles.loadingBox}>
                  <Text style={styles.loadingText}>Nenhum tipo de variação encontrado</Text>
                </View>
              }
            />
          </>
        )}
      </View>

      <Modal
        visible={modalVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setModalVisible(false)}
          />
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setModalVisible(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Text style={styles.cancel}>Cancelar</Text>
              </TouchableOpacity>
              <Text style={styles.modalTitle}>{editing ? 'Editar Tipo' : 'Novo Tipo'}</Text>
              <TouchableOpacity onPress={handleSave} disabled={!canSave} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Text style={[styles.save, !canSave && { opacity: 0.5 }]}>{editing ? 'Salvar' : 'Criar'}</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalContent} showsVerticalScrollIndicator={false}>
              <View style={styles.group}>
                <Text style={styles.label}>Nome</Text>
                <TextInput style={styles.input} value={nome} onChangeText={setNome} placeholder="Ex.: Pizza 2 Sabores" placeholderTextColor="#94A3B8" />
              </View>
              <View style={styles.row}>
                <View style={[styles.group, styles.half]}>
                  <Text style={styles.label}>Regra de Preço</Text>
                  <View style={styles.pickerBox}>
                    <Picker selectedValue={regraPreco} onValueChange={(v) => setRegraPreco(v as any)} style={styles.picker}>
                      <Picker.Item label="Mais caro" value="mais_caro" />
                      <Picker.Item label="Média" value="media" />
                      <Picker.Item label="Fixo" value="fixo" />
                    </Picker>
                  </View>
                </View>
                <View style={[styles.group, styles.half]}>
                  <Text style={styles.label}>Máx. Opções</Text>
                  <TextInput style={styles.input} value={maxOpcoes} onChangeText={setMaxOpcoes} keyboardType="numeric" placeholder="2" placeholderTextColor="#94A3B8" />
                </View>
              </View>
              {regraPreco === 'fixo' && (
                <View style={styles.group}>
                  <Text style={styles.label}>Preço Fixo (R$)</Text>
                  <TextInput style={styles.input} value={precoFixo} onChangeText={setPrecoFixo} keyboardType="numeric" placeholder="0,00" placeholderTextColor="#94A3B8" />
                </View>
              )}
              <View style={styles.group}>
                <Text style={styles.label}>Categorias permitidas</Text>
                <View style={styles.chips}>
                  {categorias.map((c) => (
                    <TouchableOpacity key={c.id} style={[styles.chip, selectedCats.includes(c.id) && styles.chipSelected]} onPress={() => handleToggleCat(c.id)}>
                      <Text style={[styles.chipText, selectedCats.includes(c.id) && styles.chipTextSelected]}>{c.nome}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  headerInner: {
    maxWidth: 1100,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
  },
  backBtn: { padding: 6, marginRight: 8 },
  title: { flex: 1, fontSize: 18, fontWeight: '700', color: '#0F172A' },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2563EB',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  createText: { color: '#fff', fontWeight: '700', fontSize: 13, marginLeft: 6 },

  mainContainer: {
    flex: 1,
    maxWidth: 1100,
    width: '100%',
    alignSelf: 'center',
  },
  loadingBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 32 },
  loadingText: { marginLeft: 8, color: '#64748B', fontSize: 14 },

  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fff',
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchInput: { flex: 1, color: '#0F172A', fontSize: 14, padding: 0 },

  filtersBarWrapper: {
    backgroundColor: 'transparent',
    marginBottom: 8,
  },
  filtersContent: {
    paddingHorizontal: 16,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: '#fff',
  },
  filterChipActive: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
  },
  filterChipText: { color: '#475569', fontSize: 12, fontWeight: '500' },
  filterChipTextActive: { color: '#2563EB', fontWeight: '700' },

  list: { paddingHorizontal: 16, paddingBottom: 24 },
  columnWrapper: { gap: 12 },

  itemRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  itemInfo: { flex: 1, marginRight: 12 },
  itemTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  itemSub: { fontSize: 12, color: '#64748B', marginTop: 3 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  chip: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    backgroundColor: '#F8FAFC',
  },
  chipSelected: { borderColor: '#2563EB', backgroundColor: '#EFF6FF' },
  chipText: { color: '#475569', fontSize: 11, fontWeight: '500' },
  chipTextSelected: { color: '#2563EB', fontWeight: '700' },
  itemActions: { flexDirection: 'row', gap: 6 },
  actionBtn: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Modal Centralizado
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  modalContainer: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '90%',
    backgroundColor: '#fff',
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 10,
    display: 'flex',
    flexDirection: 'column',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    backgroundColor: '#fff',
  },
  cancel: { color: '#64748B', fontSize: 14, fontWeight: '500' },
  modalTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  save: { color: '#2563EB', fontSize: 14, fontWeight: '700' },
  modalContent: { padding: 16 },
  group: { marginBottom: 14 },
  label: { fontSize: 12, fontWeight: '600', color: '#475569', marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#fff',
    color: '#0F172A',
    fontSize: 14,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  half: { flex: 1 },
  pickerBox: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    backgroundColor: '#fff',
    overflow: 'hidden',
  },
  picker: { height: 42 },
});