import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  RefreshControl,
  TextInput,
  Platform,
  Modal,
  ScrollView,
} from 'react-native';
import { router, useFocusEffect, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/contexts/AuthContext';
import { setorImpressaoService, printerService } from '../../src/services/api';

type ModoEnvio = 'impressora' | 'whatsapp';

interface Setor {
  id: number;
  nome: string;
  descricao?: string;
  modoEnvio: ModoEnvio;
  whatsappDestino?: string;
  printerId?: string | number;
  ativo: boolean;
}

interface PrinterItem {
  id: string;
  nome: string;
}

export default function ListagemSetoresScreen() {
  const { hasPermission } = useAuth() as any;
  const [setores, setSetores] = useState<Setor[]>([]);
  const [printers, setPrinters] = useState<PrinterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [filtered, setFiltered] = useState<Setor[]>([]);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Estados do Modal Rápido Completo
  const [modalVisible, setModalVisible] = useState(false);
  const [editingSetor, setEditingSetor] = useState<Setor | null>(null);
  const [nomeForm, setNomeForm] = useState('');
  const [descricaoForm, setDescricaoForm] = useState('');
  const [modoEnvioForm, setModoEnvioForm] = useState<ModoEnvio>('impressora');
  const [whatsappForm, setWhatsappForm] = useState('');
  const [printerIdForm, setPrinterIdForm] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!hasPermission('produtos')) {
      Alert.alert('Acesso Negado', 'Você não tem permissão para acessar esta funcionalidade.');
      router.back();
    }
  }, [hasPermission]);

  useFocusEffect(
    useCallback(() => {
      if (hasPermission('produtos')) {
        loadData();
      }
    }, [hasPermission])
  );

  useEffect(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) {
      setFiltered(setores);
      return;
    }
    setFiltered(
      setores.filter(
        s =>
          (s.nome && s.nome.toLowerCase().includes(q)) ||
          (s.descricao && s.descricao.toLowerCase().includes(q)) ||
          (s.whatsappDestino && s.whatsappDestino.includes(q))
      )
    );
  }, [searchText, setores]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [respSetores, respPrinters] = await Promise.all([
        setorImpressaoService.list(),
        printerService.list().catch(() => ({ data: [] })),
      ]);

      const body = respSetores?.data;
      const items = Array.isArray(body)
        ? body
        : Array.isArray(body?.data)
        ? body.data
        : [];
      setSetores(items);

      const pData = Array.isArray(respPrinters?.data) ? respPrinters.data : [];
      setPrinters(
        pData.map((p: any) => ({
          id: String(p.id ?? p._id),
          nome: p.nome || 'Impressora sem nome',
        }))
      );
    } catch (error) {
      console.error('Erro ao carregar setores:', error);
      showMessage('error', 'Erro ao carregar dados. Verifique sua conexão.');
      setSetores([]);
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const showMessage = (type: 'success' | 'error', text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3500);
  };

  const handleOpenCreate = () => {
    setEditingSetor(null);
    setNomeForm('');
    setDescricaoForm('');
    setModoEnvioForm('impressora');
    setWhatsappForm('');
    setPrinterIdForm(printers.length > 0 ? printers[0].id : '');
    setModalVisible(true);
  };

  const handleOpenEdit = (setor: Setor) => {
    setEditingSetor(setor);
    setNomeForm(setor.nome || '');
    setDescricaoForm(setor.descricao || '');
    setModoEnvioForm(setor.modoEnvio || 'impressora');
    setWhatsappForm(setor.whatsappDestino || '');
    setPrinterIdForm(setor.printerId ? String(setor.printerId) : (printers.length > 0 ? printers[0].id : ''));
    setModalVisible(true);
  };

  const handleSaveModal = async () => {
    const nomeLimpo = nomeForm.trim();
    if (!nomeLimpo) {
      if (Platform.OS === 'web') {
        window.alert('Informe o nome do setor.');
      } else {
        Alert.alert('Atenção', 'Informe o nome do setor.');
      }
      return;
    }

    if (modoEnvioForm === 'whatsapp' && !whatsappForm.trim()) {
      const msg = 'Informe o número do WhatsApp de destino.';
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert('Atenção', msg);
      return;
    }

    try {
      setSubmitting(true);
      const payload: any = {
        nome: nomeLimpo,
        descricao: descricaoForm.trim(),
        modoEnvio: modoEnvioForm,
        whatsappDestino: modoEnvioForm === 'whatsapp' ? whatsappForm.trim() : '',
        printerId: modoEnvioForm === 'impressora' && printerIdForm ? printerIdForm : undefined,
      };

      if (editingSetor) {
        await setorImpressaoService.update(editingSetor.id, payload);
        showMessage('success', `Setor "${nomeLimpo}" atualizado com sucesso!`);
      } else {
        payload.ativo = true;
        await setorImpressaoService.create(payload);
        showMessage('success', `Setor "${nomeLimpo}" cadastrado com sucesso!`);
      }

      await loadData();
      setModalVisible(false);
    } catch (err: any) {
      console.error('Erro ao salvar setor:', err);
      const msg = err?.response?.data?.error || 'Erro ao salvar setor.';
      if (Platform.OS === 'web') window.alert(msg);
      else Alert.alert('Erro', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = (setor: Setor) => {
    const performDelete = async () => {
      try {
        await setorImpressaoService.delete(setor.id);
        setSetores(prev => prev.filter(s => s.id !== setor.id));
        showMessage('success', 'Setor excluído com sucesso.');
      } catch (error: any) {
        console.error('Erro ao excluir setor:', error);
        const errorMsg = error?.response?.data?.error || 'Erro ao excluir setor.';
        showMessage('error', errorMsg);
      }
    };

    if (Platform.OS === 'web') {
      if (confirm(`Tem certeza que deseja excluir o setor "${setor.nome}"?`)) {
        performDelete();
      }
      return;
    }

    Alert.alert(
      'Excluir Setor',
      `Tem certeza que deseja excluir o setor "${setor.nome}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Excluir', style: 'destructive', onPress: performDelete },
      ]
    );
  };

  const toggleStatus = (setor: Setor) => {
    const next = !setor.ativo;
    const action = next ? 'ativar' : 'desativar';

    const performToggle = async () => {
      try {
        await setorImpressaoService.update(setor.id, { ativo: next });
        setSetores(prev => prev.map(s => (s.id === setor.id ? { ...s, ativo: next } : s)));
        showMessage('success', `Setor ${next ? 'ativado' : 'desativado'} com sucesso!`);
      } catch (error) {
        console.error('Erro ao alterar status:', error);
        showMessage('error', 'Erro ao alterar status do setor.');
      }
    };

    if (Platform.OS === 'web') {
      if (confirm(`Deseja ${action} o setor "${setor.nome}"?`)) {
        performToggle();
      }
      return;
    }

    Alert.alert(
      'Alterar Status',
      `Deseja ${action} o setor "${setor.nome}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Confirmar', onPress: performToggle },
      ]
    );
  };

  const getPrinterName = (printerId?: string | number) => {
    if (!printerId) return null;
    const p = printers.find(pr => String(pr.id) === String(printerId));
    return p ? p.nome : null;
  };

  const renderItem = ({ item }: { item: Setor }) => {
    const isWhatsapp = item.modoEnvio === 'whatsapp';
    const printerName = !isWhatsapp ? getPrinterName(item.printerId) : null;

    return (
      <View style={styles.setorRow}>
        {/* Coluna da Esquerda: Informações e Metadados */}
        <View style={styles.setorInfoCol}>
          <View style={styles.nameRow}>
            <Text style={styles.setorName} numberOfLines={1}>
              {item.nome}
            </Text>

            {/* Badge de Status */}
            <View style={[styles.statusBadge, item.ativo ? styles.activeBadge : styles.inactiveBadge]}>
              <View
                style={[
                  styles.statusDot,
                  { backgroundColor: item.ativo ? '#16A34A' : '#D97706' },
                ]}
              />
              <Text
                style={[
                  styles.statusText,
                  item.ativo ? styles.activeText : styles.inactiveText,
                ]}
              >
                {item.ativo ? 'Ativo' : 'Inativo'}
              </Text>
            </View>

            {/* Chip de Modo de Envio */}
            <View
              style={[
                styles.modoChip,
                isWhatsapp ? styles.modoChipWhatsapp : styles.modoChipPrinter,
              ]}
            >
              <Ionicons
                name={isWhatsapp ? 'logo-whatsapp' : 'print'}
                size={11}
                color={isWhatsapp ? '#059669' : '#2563EB'}
              />
              <Text
                style={[
                  styles.modoChipText,
                  { color: isWhatsapp ? '#059669' : '#2563EB' },
                ]}
              >
                {isWhatsapp ? 'WhatsApp' : 'Impressora'}
              </Text>
            </View>
          </View>

          {/* Descrição e Destino */}
          {!!item.descricao && (
            <Text style={styles.setorDescription} numberOfLines={1}>
              {item.descricao}
            </Text>
          )}

          <View style={styles.metaRow}>
            {isWhatsapp && !!item.whatsappDestino && (
              <Text style={styles.metaText}>
                Destino: <Text style={styles.metaHighlight}>{item.whatsappDestino}</Text>
              </Text>
            )}
            {!isWhatsapp && printerName && (
              <Text style={styles.metaText}>
                Dispositivo: <Text style={styles.metaHighlight}>{printerName}</Text>
              </Text>
            )}
          </View>
        </View>

        {/* Coluna da Direita: Ações Compactas */}
        <View style={styles.setorActionsCol}>
          <TouchableOpacity
            style={styles.actionBtnEdit}
            onPress={() => handleOpenEdit(item)}
            activeOpacity={0.7}
          >
            <Ionicons name="pencil" size={13} color="#2563EB" />
            <Text style={styles.actionBtnEditText}>Editar</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.actionBtnToggle,
              item.ativo ? styles.actionBtnTogglePause : styles.actionBtnTogglePlay,
            ]}
            onPress={() => toggleStatus(item)}
            activeOpacity={0.7}
          >
            <Ionicons
              name={item.ativo ? 'pause' : 'play'}
              size={12}
              color={item.ativo ? '#B45309' : '#047857'}
            />
            <Text
              style={[
                styles.actionBtnToggleText,
                { color: item.ativo ? '#B45309' : '#047857' },
              ]}
            >
              {item.ativo ? 'Desativar' : 'Ativar'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionBtnDelete}
            onPress={() => handleDelete(item)}
            activeOpacity={0.7}
          >
            <Ionicons name="trash-outline" size={13} color="#DC2626" />
            <Text style={styles.actionBtnDeleteText}>Excluir</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  if (!hasPermission('produtos')) {
    return null;
  }

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Stack.Screen options={{ headerShown: false }} />
        <ActivityIndicator size="large" color="#2563EB" />
        <Text style={styles.loadingText}>Carregando setores de impressão...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Remove o topo duplicado do Expo Router */}
      <Stack.Screen options={{ headerShown: false }} />

      {/* Cabeçalho Único e Moderno Dark Slate */}
      <View style={styles.header}>
        <View style={styles.headerInner}>
          <View style={styles.headerLeft}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
            </TouchableOpacity>
            <View>
              <Text style={styles.headerTitle}>Setores de Impressão</Text>
              <Text style={styles.headerSubtitle}>
                {setores.length} setor{setores.length === 1 ? '' : 'es'} cadastrado{setores.length === 1 ? '' : 's'}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.addButton}
            onPress={handleOpenCreate}
            activeOpacity={0.8}
          >
            <Ionicons name="add-circle" size={18} color="#FFFFFF" />
            <Text style={styles.addButtonText}>+ Novo Setor</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Conteúdo Centralizado Responsivo */}
      <View style={styles.contentWrapper}>
        {message && (
          <View
            style={[
              styles.messageBanner,
              message.type === 'error' ? styles.errorBanner : styles.successBanner,
            ]}
          >
            <Ionicons
              name={message.type === 'error' ? 'alert-circle' : 'checkmark-circle'}
              size={18}
              color={message.type === 'error' ? '#DC2626' : '#16A34A'}
            />
            <Text
              style={[
                styles.messageText,
                { color: message.type === 'error' ? '#991B1B' : '#166534' },
              ]}
            >
              {message.text}
            </Text>
          </View>
        )}

        {/* Barra de Busca com Filtro */}
        <View style={styles.searchContainer}>
          <Ionicons name="search" size={18} color="#64748B" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Buscar por nome, descrição ou WhatsApp..."
            placeholderTextColor="#94A3B8"
            value={searchText}
            onChangeText={setSearchText}
          />
          {searchText.length > 0 && (
            <TouchableOpacity
              style={styles.clearButton}
              onPress={() => setSearchText('')}
            >
              <Ionicons name="close-circle" size={18} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>

        {/* Listagem de Setores */}
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.listContainer}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="print-outline" size={54} color="#CBD5E1" />
              <Text style={styles.emptyTitle}>
                {searchText ? 'Nenhum setor encontrado' : 'Nenhum setor cadastrado'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {searchText
                  ? 'Tente buscar com outro termo'
                  : 'Cadastre seu primeiro setor (ex: Cozinha, Bar, Churrasqueira) para direcionar pedidos.'}
              </Text>
              {!searchText && (
                <TouchableOpacity
                  style={styles.emptyButton}
                  onPress={handleOpenCreate}
                >
                  <Ionicons name="add" size={18} color="#FFFFFF" />
                  <Text style={styles.emptyButtonText}>Cadastrar Setor</Text>
                </TouchableOpacity>
              )}
            </View>
          }
        />
      </View>

      {/* Modal Rápido Completo de Criação / Edição de Setor */}
      <Modal
        visible={modalVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => {
          if (!submitting) setModalVisible(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="print" size={20} color="#2563EB" />
                <Text style={styles.modalTitle}>
                  {editingSetor ? 'Editar Setor' : 'Novo Setor de Impressão'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setModalVisible(false)}
                disabled={submitting}
              >
                <Ionicons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 480 }}>
              <Text style={styles.modalSubtitle}>
                {editingSetor
                  ? 'Atualize as informações do setor e as preferências de envio.'
                  : 'Configure o setor para roteamento de pedidos na produção.'}
              </Text>

              {/* Nome */}
              <Text style={styles.fieldLabel}>Nome do Setor *</Text>
              <TextInput
                style={styles.input}
                placeholder="Ex: Bar, Cozinha, Chapa, Sushibar..."
                value={nomeForm}
                onChangeText={setNomeForm}
                autoFocus={true}
                editable={!submitting}
              />

              {/* Descrição */}
              <Text style={[styles.fieldLabel, { marginTop: 12 }]}>Descrição (Opcional)</Text>
              <TextInput
                style={[styles.input, styles.inputDesc]}
                placeholder="Ex: Setor de preparo de bebidas e drinks..."
                value={descricaoForm}
                onChangeText={setDescricaoForm}
                multiline
                numberOfLines={2}
                editable={!submitting}
              />

              {/* Modo de Envio (Toggle Segmentado) */}
              <Text style={[styles.fieldLabel, { marginTop: 12 }]}>Modo de Envio *</Text>
              <View style={styles.modoToggleGroup}>
                <TouchableOpacity
                  style={[
                    styles.modoToggleBtn,
                    modoEnvioForm === 'impressora' && styles.modoToggleBtnActive,
                  ]}
                  onPress={() => setModoEnvioForm('impressora')}
                  disabled={submitting}
                >
                  <Ionicons
                    name="print"
                    size={16}
                    color={modoEnvioForm === 'impressora' ? '#2563EB' : '#64748B'}
                  />
                  <Text
                    style={[
                      styles.modoToggleText,
                      modoEnvioForm === 'impressora' && styles.modoToggleTextActive,
                    ]}
                  >
                    Impressora
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.modoToggleBtn,
                    modoEnvioForm === 'whatsapp' && styles.modoToggleBtnActive,
                  ]}
                  onPress={() => setModoEnvioForm('whatsapp')}
                  disabled={submitting}
                >
                  <Ionicons
                    name="logo-whatsapp"
                    size={16}
                    color={modoEnvioForm === 'whatsapp' ? '#059669' : '#64748B'}
                  />
                  <Text
                    style={[
                      styles.modoToggleText,
                      modoEnvioForm === 'whatsapp' && { color: '#059669', fontWeight: '700' },
                    ]}
                  >
                    WhatsApp
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Seletor de Impressora */}
              {modoEnvioForm === 'impressora' && (
                <View style={{ marginTop: 12 }}>
                  <Text style={styles.fieldLabel}>Impressora Vinculada</Text>
                  {printers.length === 0 ? (
                    <View style={styles.emptyPrintersNotice}>
                      <Ionicons name="information-circle-outline" size={16} color="#B45309" />
                      <Text style={styles.emptyPrintersText}>
                        Nenhuma impressora encontrada no sistema.
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.printerOptionsList}>
                      {printers.map(p => {
                        const isSelected = printerIdForm === p.id;
                        return (
                          <TouchableOpacity
                            key={p.id}
                            style={[
                              styles.printerOptionItem,
                              isSelected && styles.printerOptionItemSelected,
                            ]}
                            onPress={() => setPrinterIdForm(p.id)}
                            disabled={submitting}
                          >
                            <Ionicons
                              name={isSelected ? 'radio-button-on' : 'radio-button-off'}
                              size={16}
                              color={isSelected ? '#2563EB' : '#94A3B8'}
                            />
                            <Text
                              style={[
                                styles.printerOptionText,
                                isSelected && styles.printerOptionTextSelected,
                              ]}
                            >
                              {p.nome}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
                </View>
              )}

              {/* Campo de WhatsApp */}
              {modoEnvioForm === 'whatsapp' && (
                <View style={{ marginTop: 12 }}>
                  <Text style={styles.fieldLabel}>Número do WhatsApp *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Ex: 5511999998888 (com DDI e DDD)"
                    value={whatsappForm}
                    onChangeText={setWhatsappForm}
                    keyboardType="phone-pad"
                    editable={!submitting}
                  />
                  <Text style={styles.helperText}>
                    Informe o número completo (ex: 55 para Brasil + DDD + número).
                  </Text>
                </View>
              )}
            </ScrollView>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                onPress={() => setModalVisible(false)}
                disabled={submitting}
                style={styles.cancelBtn}
              >
                <Text style={styles.cancelBtnText}>Cancelar</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleSaveModal}
                disabled={submitting}
                style={[styles.saveBtn, submitting && { backgroundColor: '#93C5FD' }]}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                    <Text style={styles.saveBtnText}>Salvar</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    backgroundColor: '#1E293B',
    paddingTop: Platform.OS === 'web' ? 14 : 46,
    paddingBottom: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  headerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backButton: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#334155',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 1,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2563EB',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 6,
  },
  addButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  contentWrapper: {
    flex: 1,
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  messageBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    marginBottom: 10,
  },
  successBanner: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  errorBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  messageText: {
    fontSize: 13,
    fontWeight: '600',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    padding: 0,
  },
  clearButton: {
    padding: 2,
  },
  listContainer: {
    paddingBottom: 24,
  },
  setorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
    flexWrap: 'wrap',
    gap: 8,
  },
  setorInfoCol: {
    flex: 1,
    minWidth: 180,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  setorName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 12,
    gap: 5,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  activeBadge: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  inactiveBadge: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
  },
  activeText: {
    color: '#16A34A',
  },
  inactiveText: {
    color: '#D97706',
  },
  modoChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  modoChipPrinter: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  modoChipWhatsapp: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  modoChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  setorDescription: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
    gap: 12,
  },
  metaText: {
    fontSize: 11,
    color: '#94A3B8',
  },
  metaHighlight: {
    color: '#475569',
    fontWeight: '500',
  },
  setorActionsCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionBtnEdit: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    gap: 4,
  },
  actionBtnEditText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2563EB',
  },
  actionBtnToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    gap: 4,
  },
  actionBtnTogglePause: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  actionBtnTogglePlay: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  actionBtnToggleText: {
    fontSize: 12,
    fontWeight: '600',
  },
  actionBtnDelete: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    gap: 4,
  },
  actionBtnDeleteText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#DC2626',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    gap: 10,
  },
  loadingText: {
    fontSize: 14,
    color: '#64748B',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#334155',
    marginTop: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 10,
  },
  emptyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2563EB',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
    gap: 6,
  },
  emptyButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    zIndex: 99999,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 20,
    width: '100%',
    maxWidth: 460,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalSubtitle: {
    fontSize: 13,
    color: '#64748B',
    marginBottom: 14,
    lineHeight: 18,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: '#0F172A',
  },
  inputDesc: {
    minHeight: 52,
    textAlignVertical: 'top',
  },
  helperText: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 4,
  },
  modoToggleGroup: {
    flexDirection: 'row',
    gap: 8,
  },
  modoToggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  modoToggleBtnActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  modoToggleText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#64748B',
  },
  modoToggleTextActive: {
    color: '#2563EB',
    fontWeight: '700',
  },
  emptyPrintersNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFBEB',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  emptyPrintersText: {
    fontSize: 12,
    color: '#B45309',
  },
  printerOptionsList: {
    gap: 6,
  },
  printerOptionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  printerOptionItemSelected: {
    borderColor: '#93C5FD',
    backgroundColor: '#EFF6FF',
  },
  printerOptionText: {
    fontSize: 13,
    color: '#334155',
  },
  printerOptionTextSelected: {
    color: '#1D4ED8',
    fontWeight: '600',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 20,
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: '#2563EB',
  },
  saveBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
