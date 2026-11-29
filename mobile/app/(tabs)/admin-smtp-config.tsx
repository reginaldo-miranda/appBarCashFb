import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { configService } from '../../src/services/api/configService';
import { SafeIcon } from '../../components/SafeIcon';
import ScreenIdentifier from '../../src/components/ScreenIdentifier';

export default function AdminSmtpConfigScreen() {
  const [config, setConfig] = useState({
    host: '',
    port: '',
    user: '',
    password: '',
    sender: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    loadConfig();
  }, []);

  const showStatus = (type: 'success' | 'error', text: string) => {
    setStatusMessage({ type, text });
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const loadConfig = async () => {
    try {
      setLoading(true);
      const res = await configService.getSmtpConfig();
      if (res.data?.data) {
        setConfig(prev => ({ ...prev, ...res.data.data }));
      }
    } catch (error) {
      console.error('Erro ao carregar configurações SMTP:', error);
      showStatus('error', 'Não foi possível carregar as configurações de e-mail.');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      await configService.saveSmtpConfig(config);
      const msg = 'Configurações de SMTP salvas com sucesso!';
      showStatus('success', msg);

      if (Platform.OS === 'web') {
        window.alert(msg);
      } else {
        Alert.alert('Sucesso', msg);
      }
    } catch (error: any) {
      console.error('Erro ao salvar SMTP:', error);
      const msg = error.response?.data?.message || 'Falha ao salvar.';
      showStatus('error', msg);
      if (Platform.OS === 'web') {
        window.alert('Erro: ' + msg);
      } else {
        Alert.alert('Erro', msg);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!config.host || !config.port || !config.user || !config.sender) {
      const msg = 'Preencha todos os campos antes de testar a conexão.';
      showStatus('error', msg);
      if (Platform.OS === 'web') {
        window.alert(msg);
      } else {
        Alert.alert('Atenção', msg);
      }
      return;
    }

    try {
      setTesting(true);
      const res = await configService.testSmtpConnection(config);
      const msg = res.data?.message || 'E-mail de teste enviado com sucesso!';
      showStatus('success', msg);
      if (Platform.OS === 'web') {
        window.alert(msg);
      } else {
        Alert.alert('Sucesso', msg);
      }
    } catch (error: any) {
      console.error('Erro no teste SMTP:', error);
      const msg =
        error.response?.data?.message ||
        'Falha ao enviar e-mail de teste. Verifique suas credenciais.';
      showStatus('error', msg);
      if (Platform.OS === 'web') {
        window.alert('Erro: ' + msg);
      } else {
        Alert.alert('Erro', msg);
      }
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#2563EB" />
        <Text style={styles.loadingText}>Carregando configurações...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenIdentifier screenName="Admin - Configuração de E-mail" />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          {/* Cabeçalho Interno Compacto */}
          <View style={styles.cardHeader}>
            <View style={styles.cardHeaderIcon}>
              <SafeIcon name="mail" size={20} color="#2563EB" fallbackText="📧" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Servidor de Saída (SMTP)</Text>
              <Text style={styles.cardSubtitle}>
                Configure as credenciais para disparo de e-mails do sistema (NFC-e, relatórios e alertas).
              </Text>
            </View>
          </View>

          {/* Mensagem de Feedback Inline */}
          {statusMessage && (
            <View
              style={[
                styles.feedbackBanner,
                statusMessage.type === 'error'
                  ? styles.feedbackBannerError
                  : styles.feedbackBannerSuccess,
              ]}
            >
              <SafeIcon
                name={statusMessage.type === 'error' ? 'alert-circle' : 'checkmark-circle'}
                size={16}
                color={statusMessage.type === 'error' ? '#DC2626' : '#16A34A'}
                fallbackText={statusMessage.type === 'error' ? '⚠️' : '✓'}
              />
              <Text
                style={[
                  styles.feedbackText,
                  { color: statusMessage.type === 'error' ? '#991B1B' : '#166534' },
                ]}
              >
                {statusMessage.text}
              </Text>
            </View>
          )}

          {/* Linha 1: Host e Porta lado a lado */}
          <View style={styles.row}>
            <View style={[styles.col, { flex: 3 }]}>
              <Text style={styles.label}>Servidor SMTP (Host) *</Text>
              <TextInput
                style={styles.input}
                placeholder="Ex: smtp.gmail.com"
                placeholderTextColor="#94A3B8"
                value={config.host}
                onChangeText={(text) => setConfig({ ...config, host: text })}
                autoCapitalize="none"
              />
            </View>

            <View style={[styles.col, { flex: 1, minWidth: 90 }]}>
              <Text style={styles.label}>Porta *</Text>
              <TextInput
                style={styles.input}
                placeholder="465 / 587"
                placeholderTextColor="#94A3B8"
                value={String(config.port || '')}
                onChangeText={(text) => setConfig({ ...config, port: text })}
                keyboardType="numeric"
              />
            </View>
          </View>

          {/* Linha 2: E-mail Remetente e Usuário lado a lado */}
          <View style={styles.row}>
            <View style={[styles.col, { flex: 1 }]}>
              <Text style={styles.label}>E-mail do Remetente (De) *</Text>
              <TextInput
                style={styles.input}
                placeholder="Ex: financeiro@minhaempresa.com"
                placeholderTextColor="#94A3B8"
                value={config.sender}
                onChangeText={(text) => setConfig({ ...config, sender: text })}
                autoCapitalize="none"
                keyboardType="email-address"
              />
            </View>

            <View style={[styles.col, { flex: 1 }]}>
              <Text style={styles.label}>Usuário de Autenticação *</Text>
              <TextInput
                style={styles.input}
                placeholder="Ex: usuario@gmail.com"
                placeholderTextColor="#94A3B8"
                value={config.user}
                onChangeText={(text) => setConfig({ ...config, user: text })}
                autoCapitalize="none"
                keyboardType="email-address"
              />
            </View>
          </View>

          {/* Linha 3: Senha com toggle de exibição */}
          <View style={styles.col}>
            <Text style={styles.label}>Senha de Autenticação / Senha de App *</Text>
            <View style={styles.passwordContainer}>
              <TextInput
                style={styles.passwordInput}
                placeholder="Sua senha ou App Password gerada"
                placeholderTextColor="#94A3B8"
                value={config.password}
                onChangeText={(text) => setConfig({ ...config, password: text })}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity
                style={styles.eyeBtn}
                onPress={() => setShowPassword(!showPassword)}
                activeOpacity={0.7}
              >
                <SafeIcon
                  name={showPassword ? 'eye-off' : 'eye'}
                  size={18}
                  color="#64748B"
                  fallbackText={showPassword ? '🙈' : '👁️'}
                />
              </TouchableOpacity>
            </View>
            <Text style={styles.helperText}>
              Para Gmail/Outlook, utilize uma "Senha de Aplicativo" de 16 dígitos com autenticação em 2 fatores.
            </Text>
          </View>

          {/* Rodapé com Ações Elegantes */}
          <View style={styles.actionsBox}>
            <TouchableOpacity
              style={[
                styles.btnAction,
                styles.btnTest,
                (testing || saving) && styles.btnDisabled,
              ]}
              onPress={handleTest}
              disabled={testing || saving}
              activeOpacity={0.8}
            >
              {testing ? (
                <ActivityIndicator color="#2563EB" size="small" />
              ) : (
                <>
                  <SafeIcon name="paper-plane" size={16} color="#2563EB" fallbackText="🚀" />
                  <Text style={styles.btnTestText}>Testar Conexão</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.btnAction,
                styles.btnSave,
                (testing || saving) && styles.btnDisabled,
              ]}
              onPress={handleSave}
              disabled={testing || saving}
              activeOpacity={0.8}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <SafeIcon name="save" size={16} color="#FFFFFF" fallbackText="💾" />
                  <Text style={styles.btnSaveText}>Salvar Configuração</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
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
  scrollContent: {
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    gap: 10,
  },
  loadingText: {
    color: '#64748B',
    fontSize: 14,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 20,
    width: '100%',
    maxWidth: 760,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
    gap: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  cardHeaderIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  cardSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 16,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 8,
  },
  feedbackBannerSuccess: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  feedbackBannerError: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  feedbackText: {
    fontSize: 13,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    flexWrap: 'wrap',
  },
  col: {
    minWidth: 180,
    gap: 5,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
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
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: '#0F172A',
  },
  eyeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  helperText: {
    fontSize: 11,
    color: '#94A3B8',
  },
  actionsBox: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    flexWrap: 'wrap',
  },
  btnAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    gap: 6,
  },
  btnTest: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  btnTestText: {
    color: '#2563EB',
    fontWeight: '600',
    fontSize: 13,
  },
  btnSave: {
    backgroundColor: '#2563EB',
  },
  btnSaveText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  btnDisabled: {
    opacity: 0.6,
  },
});
