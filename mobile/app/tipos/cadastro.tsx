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
import { typeService } from '../../src/services/api';

interface TypeFormData {
  nome: string;
  descricao: string;
  ativo: boolean;
}

export default function CadastroTipoScreen() {
  const { hasPermission } = useAuth() as any;
  const params = useLocalSearchParams();
  const typeId = params?.id ? Number(params.id) : undefined;
  const isEditing = !!typeId;

  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(false);
  const [formData, setFormData] = useState<TypeFormData>({
    nome: '',
    descricao: '',
    ativo: true,
  });
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showMessage = (type: 'success' | 'error', text: string) => {
    setMessage({ type, text });

    // Feedback explícito para Web
    if (Platform.OS === 'web' && type === 'success') {
      setTimeout(() => {
        alert(text);
        router.back();
      }, 100);
      return;
    }

    if (type === 'success') {
      setTimeout(() => {
        router.back();
      }, 1500);
    } else {
      setTimeout(() => setMessage(null), 4000);
    }
  };

  useEffect(() => {
    const loadType = async () => {
      if (!isEditing || !typeId) return;
      try {
        setInitialLoading(true);
        const allTypes = await typeService.getAll();

        let typeList: any[] = [];
        if (Array.isArray(allTypes)) {
          typeList = allTypes;
        } else if (allTypes?.data && Array.isArray(allTypes.data)) {
          typeList = allTypes.data;
        }

        const foundType = typeList.find((t: any) => Number(t.id) === Number(typeId));

        if (foundType) {
          setFormData({
            nome: foundType.nome || '',
            descricao: foundType.descricao || '',
            ativo: foundType.ativo ?? true,
          });
        } else {
          console.warn(`Tipo ID ${typeId} não encontrado.`);
        }
      } catch (error) {
        console.error('Erro ao carregar tipo:', error);
        Alert.alert('Erro', 'Não foi possível carregar os dados do tipo.');
      } finally {
        setInitialLoading(false);
      }
    };
    loadType();
  }, [typeId]);

  // Verificar permissão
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
      showMessage('error', 'Nome do tipo é obrigatório');
      return;
    }

    try {
      setLoading(true);
      const typeData = {
        nome: formData.nome.trim(),
        descricao: formData.descricao.trim(),
        ativo: formData.ativo,
      };

      if (isEditing && typeId) {
        await typeService.update(typeId, typeData);
        showMessage('success', 'Tipo atualizado com sucesso!');
      } else {
        await typeService.create(typeData);
        showMessage('success', 'Tipo cadastrado com sucesso!');
      }
    } catch (error) {
      console.error('Erro ao salvar tipo:', error);
      showMessage('error', 'Erro ao salvar tipo. Verifique sua conexão.');
    } finally {
      setLoading(false);
    }
  };

  const updateFormData = (field: keyof TypeFormData, value: string | boolean) => {
    setFormData(prev => ({
      ...prev,
      [field]: value,
    }));
  };

  return (
    <View style={styles.container}>
      {/* Oculta o cabeçalho padrão para não duplicar */}
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header Dark Slate */}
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
                {isEditing ? 'Editar Tipo' : 'Cadastrar Tipo'}
              </Text>
              <Text style={styles.headerSubtitle}>
                {isEditing ? 'Atualize as informações do tipo' : 'Defina as informações do novo tipo'}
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

          {initialLoading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="large" color="#2563EB" />
              <Text style={styles.loadingText}>Carregando dados do tipo...</Text>
            </View>
          ) : (
            <View style={styles.form}>
              {/* Nome */}
              <View style={styles.formGroup}>
                <Text style={styles.label}>Nome do Tipo *</Text>
                <TextInput
                  style={styles.input}
                  value={formData.nome}
                  onChangeText={(text) => updateFormData('nome', text)}
                  placeholder="Ex: Importado, Nacional, Artesanal..."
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
                  placeholder="Descrição opcional do tipo de produto"
                  placeholderTextColor="#94A3B8"
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                  editable={!loading}
                />
              </View>

              {/* Status Ativo */}
              <View style={styles.switchContainer}>
                <View style={styles.switchInfo}>
                  <Text style={styles.switchTitle}>Tipo Ativo</Text>
                  <Text style={styles.switchDescription}>
                    Tipos ativos ficam disponíveis para associação a produtos
                  </Text>
                </View>
                <Switch
                  value={formData.ativo}
                  onValueChange={(value) => updateFormData('ativo', value)}
                  trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
                  thumbColor={formData.ativo ? '#2563EB' : '#F1F5F9'}
                />
              </View>

              {/* Botões */}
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
                        {isEditing ? 'Atualizar Tipo' : 'Salvar Tipo'}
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
    minHeight: 80,
    textAlignVertical: 'top',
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
