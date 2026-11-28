import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  ScrollView,
  StyleSheet,
  Platform,
  Alert,
  Linking,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { SafeIcon } from '../../components/SafeIcon';
import { findTopicById, findCategoryByTopicId } from '../data/manualContent';
import { companyService } from '../services/api';

interface ScreenHelpButtonProps {
  topicId: string;
  showLabel?: boolean;
  label?: string;
  style?: StyleProp<ViewStyle>;
  iconColor?: string;
}

export const ScreenHelpButton: React.FC<ScreenHelpButtonProps> = ({
  topicId,
  showLabel = false,
  label = 'Ajuda',
  style,
  iconColor = '#2563EB',
}) => {
  const [modalVisible, setModalVisible] = useState(false);
  const [supportPhone, setSupportPhone] = useState<string>('1934525192');

  const topic = findTopicById(topicId);
  const category = findCategoryByTopicId(topicId);

  useEffect(() => {
    let isMounted = true;
    companyService.get()
      .then((res) => {
        if (isMounted && res?.data) {
          const phone = res.data.whatsapp || res.data.telefone;
          if (phone && String(phone).trim().length >= 8) {
            setSupportPhone(String(phone).trim());
          }
        }
      })
      .catch(() => {});
    return () => { isMounted = false; };
  }, []);

  const handleOpenWhatsApp = () => {
    const raw = supportPhone.replace(/\D/g, '');
    if (!raw) return;
    const fullNumber = raw.startsWith('55') ? raw : `55${raw}`;
    const subject = topic ? topic.title : 'Dúvidas no sistema';
    const text = encodeURIComponent(`Olá! Estou com uma dúvida sobre: ${subject}`);
    const url = `https://wa.me/${fullNumber}?text=${text}`;

    if (Platform.OS === 'web') {
      window.open(url, '_blank');
    } else {
      Linking.openURL(url).catch(() => {
        Alert.alert('Erro', 'Não foi possível abrir o WhatsApp no seu dispositivo.');
      });
    }
  };

  if (!topic) {
    return null;
  }

  // Renderiza texto markdown limpo com negrito, listas e tópicos
  const renderFormattedLines = (content: string) => {
    const lines = content.split('\n');
    return lines.map((line, idx) => {
      const trimmed = line.trim();
      if (!trimmed) {
        return <View key={idx} style={{ height: 6 }} />;
      }

      const isNumbered = /^\d+\.\s/.test(trimmed);
      const isBullet = /^[-*•]\s/.test(trimmed);

      let prefix = '';
      let body = trimmed;

      if (isNumbered) {
        const match = trimmed.match(/^(\d+\.)\s*(.*)$/);
        if (match) {
          prefix = match[1];
          body = match[2];
        }
      } else if (isBullet) {
        prefix = '•';
        body = trimmed.replace(/^[-*•]\s*/, '');
      }

      const segments = body.split(/(\*\*.*?\*\*)/g);

      return (
        <View
          key={idx}
          style={[
            styles.lineRow,
            (isNumbered || isBullet) && styles.listLineRow,
          ]}
        >
          {prefix ? (
            <Text style={[styles.prefixText, isNumbered ? styles.numberPrefix : styles.bulletPrefix]}>
              {prefix}{' '}
            </Text>
          ) : null}
          <Text style={styles.lineBodyText}>
            {segments.map((seg, sIdx) => {
              if (seg.startsWith('**') && seg.endsWith('**')) {
                return (
                  <Text key={sIdx} style={styles.boldText}>
                    {seg.slice(2, -2)}
                  </Text>
                );
              }
              return <Text key={sIdx}>{seg}</Text>;
            })}
          </Text>
        </View>
      );
    });
  };

  return (
    <>
      <TouchableOpacity
        style={[styles.button, showLabel ? styles.buttonWithLabel : styles.buttonIconOnly, style]}
        onPress={() => setModalVisible(true)}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        accessibilityLabel="Ajuda e orientações sobre esta tela"
      >
        <SafeIcon name="help-circle-outline" size={showLabel ? 16 : 20} color={iconColor} fallbackText="?" />
        {showLabel && <Text style={[styles.buttonLabel, { color: iconColor }]}>{label}</Text>}
      </TouchableOpacity>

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
          <View style={styles.modalCard}>
            {/* Header */}
            <View style={styles.modalHeader}>
              <View style={styles.headerLeft}>
                <View style={styles.iconCircle}>
                  <SafeIcon name="book-outline" size={18} color="#2563EB" fallbackText="📖" />
                </View>
                <View style={{ flex: 1 }}>
                  {category && (
                    <Text style={styles.categoryTitle} numberOfLines={1}>
                      {category.title}
                    </Text>
                  )}
                  <Text style={styles.topicTitle}>{topic.title}</Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={() => setModalVisible(false)}
                style={styles.closeBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <SafeIcon name="close" size={20} color="#64748B" fallbackText="✕" />
              </TouchableOpacity>
            </View>

            {/* Conteúdo */}
            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <View style={styles.contentCard}>
                {renderFormattedLines(topic.content)}
              </View>

              {/* Botão de WhatsApp para suporte direto */}
              <TouchableOpacity
                style={styles.whatsAppBtn}
                onPress={handleOpenWhatsApp}
                activeOpacity={0.8}
              >
                <SafeIcon name="logo-whatsapp" size={18} color="#16A34A" fallbackText="📱" />
                <Text style={styles.whatsAppText}>
                  Ainda tem dúvidas? Falar no WhatsApp
                </Text>
              </TouchableOpacity>
            </ScrollView>

            {/* Rodapé */}
            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.confirmBtn}
                onPress={() => setModalVisible(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.confirmBtnText}>Entendi / Fechar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  buttonIconOnly: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  buttonWithLabel: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 4,
  },
  buttonLabel: {
    fontSize: 12,
    fontWeight: '700',
  },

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
  modalCard: {
    width: '100%',
    maxWidth: 540,
    maxHeight: '88%',
    backgroundColor: '#FFFFFF',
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
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
    gap: 10,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryTitle: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  topicTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 1,
  },
  closeBtn: {
    padding: 4,
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
  },

  modalBody: {
    flex: 1,
    padding: 16,
  },
  contentCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
  },

  lineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  listLineRow: {
    paddingLeft: 4,
  },
  prefixText: {
    fontSize: 13,
    lineHeight: 20,
    fontWeight: '700',
    color: '#2563EB',
    marginRight: 4,
  },
  numberPrefix: {
    color: '#2563EB',
  },
  bulletPrefix: {
    color: '#2563EB',
    fontSize: 16,
  },
  lineBodyText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 20,
    color: '#334155',
  },
  boldText: {
    fontWeight: '700',
    color: '#0F172A',
  },

  whatsAppBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  whatsAppText: {
    color: '#16A34A',
    fontSize: 13,
    fontWeight: '600',
  },

  modalFooter: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
  },
  confirmBtn: {
    backgroundColor: '#2563EB',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});

export default ScreenHelpButton;
