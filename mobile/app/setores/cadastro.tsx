import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Alert,
  ScrollView,
  ActivityIndicator,
  Switch,
  Platform,
} from 'react-native';
import { router, useLocalSearchParams, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/contexts/AuthContext';
import { setorImpressaoService, printerService } from '../../src/services/api';

type ModoEnvio = 'impressora' | 'whatsapp';

interface SetorFormData {
  nome: string;
  descricao: string;
  modoEnvio: ModoEnvio;
  whatsappDestino: string;
  ativo: boolean;
}

export default function CadastroSetorScreen() {
  const { hasPermission } = useAuth() as any;
  const { id } = useLocalSearchParams();
  const isEditing = !!id;
  const [loading, setLoading] = useState(false);
  const [loadingRecord, setLoadingRecord] = useState(false);
  const [formData, setFormData] = useState<SetorFormData>({
    nome: '',
    descricao: '',
    modoEnvio: 'impressora',
    whatsappDestino: '',
    ativo: true,
  });
  const [printers, setPrinters] = useState<{ id: string; nome: string }[]>([]);
  const [selectedPrinterId, setSelectedPrinterId] = useState<string>('');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (isEditing && id) loadRecord(id as string);
  }, [isEditing, id]);

  useEffect(() => {
    loadPrinters();
  }, []);

  const showMessage = (type: 'success' | 'error', text: string) => {
    setMessage({ type, text });

    if (Platform.OS === 'web' && type === 'success') {
      setTimeout(() => {
        alert(text);
        router.replace('/setores/listagem' as any);
      }, 100);
      return;
    }

    if (type === 'success') {
      setTimeout(() => {
        router.replace('/setores/listagem' as any);
      }, 1500);
    } else {
      setTimeout(() => setMessage(null), 4000);
    }
  };

  const loadRecord = async (recordId: string) => {
    setLoadingRecord(true);
    try {
      const response = await setorImpressaoService.list();
      const body = response?.data;
      const list = Array.isArray(body)
        ? body
        : Array.isArray(body?.data)
        ? body.data
        : [];

      const s = list.find((item: any) => String(item.id) === String(recordId));

      if (s) {
        setFormData({
          nome: s.nome,
          descricao: s.descricao || '',
          modoEnvio: s.modoEnvio || 'impressora',
          whatsappDestino: s.whatsappDestino || '',
          ativo: s.ativo ?? true,
        });
        setSelectedPrinterId(s.printerId ? String(s.printerId) : '');
      } else {
        Alert.alert('Erro', 'Setor não encontrado.');
        router.back();
      }
    } catch (error) {
      console.error('Erro ao carregar setor:', error);
      Alert.alert('Erro', 'Não foi possível carregar os dados do setor.');
      router.back();
    } finally {
      setLoadingRecord(false);
    }
  };

  const loadPrinters = async () => {
    try {
      const resp = await printerService.list();
      const data = Array.isArray(resp?.data) ? resp.data : [];
      setPrinters(
        data.map((p: any) => ({
          id: String(p.id ?? p._id),
          nome: p.nome || 'Impressora sem nome',
        }))
      );
    } catch (error) {
      setPrinters([]);
    }
  };

  if (!hasPermission('produtos')) {
    return (
      <View style={styles.accessDenied}>
        <Ionicons name="lock-closed" size={64} color="#64748B" />
        <Text style={styles.accessDeniedText}>Acesso Negado</Text>
        <Text style={styles.accessDeniedSubtext}>
          Você não tem permissão para acessar esta tela
        </Text>
      </View>
    );
  }

  const handleSave = async () => {
    if (!formData.nome.trim()) {
      showMessage('error', 'Nome do setor é obrigatório');
      return;
    }
    if (formData.modoEnvio === 'whatsapp' && !formData.whatsappDestino.trim()) {
      showMessage('error', 'Informe o número do WhatsApp de destino');
      return;
    }

    try {
      setLoading(true);

      const payload = {
        nome: formData.nome.trim(),
        descricao: formData.descricao.trim(),
        modoEnvio: formData.modoEnvio,
        whatsappDestino: formData.whatsappDestino.trim(),
        printerId:
          formData.modoEnvio === 'impressora' && selectedPrinterId
            ? Number(selectedPrinterId)
            : undefined,
        ativo: formData.ativo,
      };

      if (isEditing && id) {
        await setorImpressaoService.update(id as string, payload);
        showMessage('success', 'Setor atualizado com sucesso!');
      } else {
        await setorImpressaoService.create(payload);
        showMessage('success', 'Setor cadastrado com sucesso!');
      }
    } catch (error: any) {
      const msg =
        error?.response?.data?.error ||
        error?.message ||
        'Erro ao salvar setor. Verifique sua conexão.';
      showMessage('error', msg);
    } finally {
      setLoading(false);
    }
  };

  const updateFormData = (field: keyof SetorFormData, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header Dark Slate Compacto */}
      <View style={styles.header}>
        <View style={styles.headerInner}>
          <View style={styles.headerLeft}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => router.back()}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
            </TouchableOpacity>
            <View>
              <Text style={styles.headerTitle}>
                {isEditing ? 'Editar Setor' : 'Cadastrar Setor'}
              </Text>
              <Text style={styles.headerSubtitle}>
                {isEditing ? 'Atualize as informações do setor' : 'Configure o novo setor de produção'}
              </Text>
            </View>
          </View>
        </View>
      </View>

      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.formCard}>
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

          {loadingRecord ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="large" color="#2563EB" />
              <Text style={styles.loadingText}>Carregando dados do setor...</Text>
            </View>
          ) : (
            <View style={styles.form}>
              {/* Nome */}
              <View style={styles.formGroup}>
                <Text style={styles.label}>Nome do Setor *</Text>
                <TextInput
                  style={styles.input}
                  value={formData.nome}
                  onChangeText={(text) => updateFormData('nome', text)}
                  placeholder="Ex: Bar, Cozinha, Chapa, Balcão..."
                  placeholderTextColor="#94A3B8"
                  editable={!loading}
                />
              </View>

              {/* Descrição */}
              <View style={styles.formGroup}>
                <Text style={styles.label}>Descrição (Opcional)</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  value={formData.descricao}
                  onChangeText={(text) => updateFormData('descricao', text)}
                  placeholder="Ex: Setor de preparo de lanches e porções..."
                  placeholderTextColor="#94A3B8"
                  multiline
                  numberOfLines={2}
                  textAlignVertical="top"
                  editable={!loading}
                />
              </View>

              {/* Modo de Envio */}
              <View style={styles.formGroup}>
                <Text style={styles.label}>Modo de Envio *</Text>
                <View style={styles.modoToggleGroup}>
                  <TouchableOpacity
                    style={[
                      styles.modoToggleBtn,
                      formData.modoEnvio === 'impressora' && styles.modoToggleBtnActive,
                    ]}
                    onPress={() => updateFormData('modoEnvio', 'impressora')}
                    disabled={loading}
                  >
                    <Ionicons
                      name="print"
                      size={16}
                      color={formData.modoEnvio === 'impressora' ? '#2563EB' : '#64748B'}
                    />
                    <Text
                      style={[
                        styles.modoToggleText,
                        formData.modoEnvio === 'impressora' && styles.modoToggleTextActive,
                      ]}
                    >
                      Impressora
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.modoToggleBtn,
                      formData.modoEnvio === 'whatsapp' && styles.modoToggleBtnActive,
                    ]}
                    onPress={() => updateFormData('modoEnvio', 'whatsapp')}
                    disabled={loading}
                  >
                    <Ionicons
                      name="logo-whatsapp"
                      size={16}
                      color={formData.modoEnvio === 'whatsapp' ? '#059669' : '#64748B'}
                    />
                    <Text
                      style={[
                        styles.modoToggleText,
                        formData.modoEnvio === 'whatsapp' && { color: '#059669', fontWeight: '700' },
                      ]}
                    >
                      WhatsApp
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Seção Impressora */}
              {formData.modoEnvio === 'impressora' && (
                <View style={styles.formGroup}>
                  <Text style={styles.label}>Impressora Vinculada</Text>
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
                        const isSelected = selectedPrinterId === p.id;
                        return (
                          <TouchableOpacity
                            key={p.id}
                            style={[
                              styles.printerOptionItem,
                              isSelected && styles.printerOptionItemSelected,
                            ]}
                            onPress={() => setSelectedPrinterId(p.id)}
                            disabled={loading}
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

              {/* Seção WhatsApp */}
              {formData.modoEnvio === 'whatsapp' && (
                <View style={styles.formGroup}>
                  <Text style={styles.label}>Número do WhatsApp *</Text>
                  <TextInput
                    style={styles.input}
                    value={formData.whatsappDestino}
                    onChangeText={(text) => updateFormData('whatsappDestino', text)}
                    placeholder="Ex: 5511999998888 (com DDI e DDD)"
                    placeholderTextColor="#94A3B8"
                    keyboardType="phone-pad"
                    editable={!loading}
                  />
                  <Text style={styles.helperText}>
                    Informe o código do país (55 para Brasil) + DDD + número.
                  </Text>
                </View>
              )}

              {/* Switch Ativo */}
              <View style={styles.switchContainer}>
                <View style={styles.switchInfo}>
                  <Text style={styles.switchTitle}>Setor Ativo</Text>
                  <Text style={styles.switchDescription}>
                    Setores ativos aparecem no roteamento e impressão de pedidos
                  </Text>
                </View>
                <Switch
                  value={formData.ativo}
                  onValueChange={(value) => updateFormData('ativo', value)}
                  trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
                  thumbColor={formData.ativo ? '#2563EB' : '#F1F5F9'}
                />
              </View>

              {/* Ações */}
              <View style={styles.actionButtons}>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={() => router.back()}
                  disabled={loading}
                >
                  <Text style={styles.cancelButtonText}>Cancelar</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.saveButton, loading && styles.saveButtonDisabled]}
                  onPress={handleSave}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
                      <Text style={styles.saveButtonText}>
                        {isEditing ? 'Atualizar Setor' : 'Salvar Setor'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </ScrollView>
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
    maxWidth: 640,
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
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    alignItems: 'center',
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 20,
    width: '100%',
    maxWidth: 640,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  loadingBox: {
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 14,
    color: '#64748B',
  },
  form: {
    gap: 16,
  },
  formGroup: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#F8FAFC',
    color: '#0F172A',
  },
  textArea: {
    minHeight: 70,
    textAlignVertical: 'top',
  },
  helperText: {
    fontSize: 11,
    color: '#94A3B8',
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
  switchContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    padding: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 4,
  },
  switchInfo: {
    flex: 1,
    marginRight: 16,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
  },
  switchDescription: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  actionButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  cancelButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  cancelButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#2563EB',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 8,
  },
  saveButtonDisabled: {
    backgroundColor: '#93C5FD',
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  messageBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    marginBottom: 16,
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
  accessDenied: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    backgroundColor: '#F8FAFC',
    gap: 8,
  },
  accessDeniedText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1E293B',
  },
  accessDeniedSubtext: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
  },
});
