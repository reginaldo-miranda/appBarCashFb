import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  RefreshControl,
  Modal,
  ScrollView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api, { saleService, API_URL } from '../../src/services/api';
import { printHtmlContent } from '../../src/utils/printHtml';
import SearchAndFilter from '../../src/components/SearchAndFilter';
import ScreenIdentifier from '../../src/components/ScreenIdentifier';
import { SafeIcon } from '../../components/SafeIcon';
import { useAuth } from '../../src/contexts/AuthContext';
import NfceService from '../../src/services/NfceService';
import FiscalDataValidationModal from '../../src/components/FiscalDataValidationModal';
import ImpressaoNfceModal from '../../src/components/ImpressaoNfceModal';

interface NfceData {
  id?: number;
  chave?: string;
  protocolo?: string;
  status?: string;
  numero?: number;
}

interface Sale {
  _id: string;
  id?: number;
  numeroComanda?: string;
  nomeComanda?: string;
  tipoVenda: 'balcao' | 'mesa' | 'comanda' | 'delivery';
  total: number;
  status: 'finalizada' | 'cancelada' | 'aberta';
  formaPagamento?: string;
  cliente?: {
    nome: string;
    cpf?: string;
  };
  funcionario?: {
    nome: string;
  };
  mesa?: {
    numero: number;
  };
  dataVenda: string;
  itens: SaleItem[];
  nfce?: NfceData | null;
}

interface SaleItem {
  _id: string;
  nomeProduto: string;
  quantidade: number;
  precoUnitario: number;
  subtotal: number;
}

type FilterType = 'all' | 'mesa' | 'balcao' | 'comanda' | 'delivery' | 'fiscal' | 'nao_fiscal';
type DateFilter = 'today' | 'week' | 'month' | 'all';

// ─── Utilitários ─────────────────────────────────────────────────────────────

function isFiscal(sale: Sale): boolean {
  return !!(sale.nfce && (sale.nfce as any).status === 'AUTORIZADA');
}

// ─── Componente Principal ─────────────────────────────────────────────────────

export default function HistoricoScreen() {
  const { user } = useAuth() as any;
  const [sales, setSales] = useState<Sale[]>([]);
  const [filteredSales, setFilteredSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [reprinting, setReprinting] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [typeFilter, setTypeFilter] = useState<FilterType>('all');
  const [dateFilter, setDateFilter] = useState<DateFilter>('today');

  // ── Estados NFC-e Retroativa ───────────────────────────────────────────────
  const [fiscalModalVisible, setFiscalModalVisible] = useState(false);
  const [missingFiscalProducts, setMissingFiscalProducts] = useState<any[]>([]);
  const [pendingNfceSaleId, setPendingNfceSaleId] = useState<string | null>(null);

  // Estados ImpressaoNfceModal
  const [nfceModalVisible, setNfceModalVisible] = useState(false);
  const [nfceStatus, setNfceStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [nfceMessage, setNfceMessage] = useState('');
  const [nfceData, setNfceData] = useState<any>(null);

  // Estados Contingência
  const [contingenciaSaleId, setContingenciaSaleId] = useState<string | null>(null);
  const [contingenciaItems, setContingenciaItems] = useState<any[]>([]);
  const [contingenciaModoAtivo, setContingenciaModoAtivo] = useState(false);

  // ── Carregamento ─────────────────────────────────────────────────────────

  const loadSales = async () => {
    try {
      const response = await saleService.list({ status: 'finalizada,cancelada' });
      const finishedSales = response.data;
      setSales(finishedSales);
      applyFilters(finishedSales, typeFilter, dateFilter, searchText);
    } catch (error: any) {
      console.error('Erro ao carregar vendas:', error);
      Alert.alert('Erro', 'Não foi possível carregar o histórico de vendas');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadSales();
    setRefreshing(false);
  };

  useFocusEffect(
    React.useCallback(() => {
      loadSales();
      NfceService.verificarStatusContingencia()
        .then(s => setContingenciaModoAtivo(s.modoAtivo))
        .catch(() => {});
    }, [])
  );

  useEffect(() => {
    applyFilters(sales, typeFilter, dateFilter, searchText);
  }, [sales, typeFilter, dateFilter, searchText]);

  // ── Filtros ───────────────────────────────────────────────────────────────

  const applyFilters = (salesData: Sale[], type: FilterType, date: DateFilter, search: string) => {
    let filtered = [...salesData];

    // Filtro por tipo/fiscal
    if (type === 'fiscal') {
      filtered = filtered.filter(s => isFiscal(s));
    } else if (type === 'nao_fiscal') {
      filtered = filtered.filter(s => !isFiscal(s));
    } else if (type !== 'all') {
      filtered = filtered.filter(s => s.tipoVenda === type);
    }

    // Filtro por data
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    switch (date) {
      case 'today':
        filtered = filtered.filter(s => new Date(s.dataVenda) >= today);
        break;
      case 'week': {
        const weekAgo = new Date(today);
        weekAgo.setDate(today.getDate() - 7);
        filtered = filtered.filter(s => new Date(s.dataVenda) >= weekAgo);
        break;
      }
      case 'month': {
        const monthAgo = new Date(today);
        monthAgo.setMonth(today.getMonth() - 1);
        filtered = filtered.filter(s => new Date(s.dataVenda) >= monthAgo);
        break;
      }
      default:
        break;
    }

    // Filtro por busca
    if (search.trim()) {
      const q = search.toLowerCase();
      filtered = filtered.filter(s =>
        (s.numeroComanda && s.numeroComanda.toLowerCase().includes(q)) ||
        (s.nomeComanda && s.nomeComanda.toLowerCase().includes(q)) ||
        (s.cliente?.nome && s.cliente.nome.toLowerCase().includes(q)) ||
        (s.cliente?.cpf && s.cliente.cpf.toLowerCase().includes(q)) ||
        (s.funcionario?.nome && s.funcionario.nome.toLowerCase().includes(q)) ||
        (s.mesa?.numero && s.mesa.numero.toString().includes(q)) ||
        s._id.toLowerCase().includes(q)
      );
    }

    setFilteredSales(filtered);
  };

  // ── Reimpressão ───────────────────────────────────────────────────────────

  const handleReprint = async (sale: Sale) => {
    if (!sale) return;

    const ehFiscal = isFiscal(sale);
    const tipoCupom = ehFiscal ? 'Cupom Fiscal NFC-e' : 'Recibo Comum';
    const saleNum = sale.numeroComanda || sale.nomeComanda || `#${sale._id.slice(-6)}`;

    // Confirmar ação
    const confirmed = await new Promise<boolean>(resolve => {
      if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof (window as any).confirm === 'function') {
        resolve((window as any).confirm(`Deseja reimprimir o ${tipoCupom} da venda ${saleNum}?`));
        return;
      }
      Alert.alert(
        'Confirmar Reimpressão',
        `Deseja reimprimir o ${tipoCupom} da venda ${saleNum}?`,
        [
          { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Reimprimir', style: 'default', onPress: () => resolve(true) },
        ],
        { cancelable: true }
      );
    });

    if (!confirmed) return;

    setReprinting(true);
    try {
      const saleId = sale.id || Number(sale._id);

      if (ehFiscal) {
        // ── Cupom Fiscal: abrir PDF do DANFE já autorizado ──────────────────
        const baseUrl = (API_URL || '').replace(/\/$/, '');
        const pdfUrl = `${baseUrl}/nfce/${saleId}/pdf`;

        try {
          const response = await api.get(`/nfce/${saleId}/pdf`);
          if (response.data && typeof response.data === 'string') {
            printHtmlContent(response.data);
          } else {
            // Web fallback: abrir em nova aba
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              window.open(pdfUrl, '_blank');
            }
          }
        } catch {
          // Fallback: abrir URL diretamente
          if (Platform.OS === 'web' && typeof window !== 'undefined') {
            window.open(pdfUrl, '_blank');
          } else {
            // Mobile: tentar via printHtmlContent com fetch
            const res = await fetch(pdfUrl);
            const html = await res.text();
            printHtmlContent(html);
          }
        }

      } else {
        // ── Cupom Comum: usar endpoint de recibo ────────────────────────────
        const response = await api.post(`/sale/${saleId}/receipt-print`);
        if (response.data && response.data.content) {
          printHtmlContent(response.data.content);
        } else {
          const msg = response.data?.message || 'Enviado para impressão';
          if (Platform.OS === 'web') window.alert(msg);
          else Alert.alert('Sucesso', msg);
        }
      }

      // ── Log da ação de reimpressão ──────────────────────────────────────
      try {
        await api.post(`/sale/${saleId}/reprint-log`, {
          userId: user?._id || user?.id || 'desconhecido',
          userName: user?.nome || user?.name || 'Usuário não identificado',
          tipo: ehFiscal ? 'fiscal' : 'comum',
        });
      } catch {
        // Log silencioso — não bloquear a reimpressão se o log falhar
      }

      if (Platform.OS === 'web') {
        window.alert(`✅ Reimpressão do ${tipoCupom} realizada com sucesso!`);
      } else {
        Alert.alert('Sucesso', `Reimpressão do ${tipoCupom} realizada com sucesso!`);
      }

    } catch (error: any) {
      console.error('Erro ao reimprimir:', error);
      const msg = error.response?.data?.error || error.response?.data?.message || error.message || 'Erro ao reimprimir cupom';
      if (Platform.OS === 'web') window.alert(`Erro: ${msg}`);
      else Alert.alert('Erro', msg);
    } finally {
      setReprinting(false);
    }
  };

  // ── Emissão Retroativa NFC-e ───────────────────────────────────────────────

  const transmitRetroNfce = async (saleIdToEmit: string, itemsOverlay?: any[], fullSale?: Sale) => {
    console.log('[Retro NFC-e] transmitRetroNfce. ID:', saleIdToEmit);
    setNfceModalVisible(true);
    setNfceStatus('loading');

    // Se modo contingência ativo, emitir diretamente em contingência
    if (contingenciaModoAtivo) {
      setNfceMessage('Emitindo em CONTINGÊNCIA (SEFAZ indisponível)...');
      try {
        const res = await NfceService.emitirContingencia(saleIdToEmit, itemsOverlay);
        if (res.ok || res.status === 'CONTINGENCIA') {
          setNfceStatus('success');
          setNfceMessage('NFC-e emitida em CONTINGÊNCIA!\nSerá transmitida automaticamente quando a SEFAZ voltar.');
          setNfceData({ ...res, isContingencia: true });
          
          // Recarrega lista e atualiza selectedSale
          await loadSales();
          try {
            const freshSaleRes = await saleService.getById(saleIdToEmit);
            if (freshSaleRes.data) {
              setSelectedSale(freshSaleRes.data);
            }
          } catch (e) {
            console.error('[Retro NFC-e] Erro ao recarregar selectedSale:', e);
          }
        } else {
          setNfceStatus('error');
          setNfceMessage(res.error || res.message || 'Erro ao emitir contingência.');
        }
      } catch (e: any) {
        setNfceStatus('error');
        setNfceMessage(typeof e === 'string' ? e : (e.message || 'Falha na emissão em contingência.'));
      }
      return;
    }

    // Fluxo normal
    setNfceMessage('Transmitindo para SEFAZ...');
    try {
      const res = await NfceService.emitir(saleIdToEmit, itemsOverlay);
      console.log('[Retro NFC-e] Resposta:', res);

      const statusRaw = (res.status || '').toUpperCase();
      const isAuth = statusRaw === 'AUTORIZADO' || statusRaw === 'AUTORIZADA';

      if (res.success || isAuth) {
        setNfceStatus('success');
        setNfceMessage('NFC-e emitida com sucesso!');
        setNfceData(res);
        
        // Recarrega lista e atualiza selectedSale
        await loadSales();
        try {
          const freshSaleRes = await saleService.getById(saleIdToEmit);
          if (freshSaleRes.data) {
            setSelectedSale(freshSaleRes.data);
          }
        } catch (e) {
          console.error('[Retro NFC-e] Erro ao recarregar selectedSale:', e);
        }
      } else {
        const isComunicacaoFalha = (res.motivo || res.message || '').toLowerCase().includes('comunica') ||
          (res.motivo || res.message || '').toLowerCase().includes('enotfound') ||
          (res.status || '').toUpperCase() === 'ERRO_COMUNICACAO' ||
          (res.status || '').toUpperCase() === 'ERRO';

        if (isComunicacaoFalha) {
          setContingenciaSaleId(saleIdToEmit);
          setContingenciaItems(itemsOverlay || []);
          setNfceStatus('error');
          setNfceMessage('SEFAZ indisponível. Deseja emitir em CONTINGÊNCIA?');
          
          if (Platform.OS !== 'web') {
            Alert.alert(
              '⚠️ SEFAZ Indisponível',
              'Não foi possível conectar à SEFAZ. Deseja emitir o cupom em MODO CONTINGÊNCIA?\n\nO cupom será gerado agora e transmitido automaticamente quando a conexão for restabelecida.',
              [
                { text: 'Não', style: 'cancel', onPress: () => {
                  setNfceStatus('error');
                  setNfceMessage(res.motivo || res.message || 'Falha de comunicação com a SEFAZ.');
                }},
                { text: 'Emitir em Contingência', onPress: async () => {
                  setNfceStatus('loading');
                  setNfceMessage('Emitindo em CONTINGÊNCIA...');
                  try {
                    if (!contingenciaModoAtivo) {
                      await NfceService.ativarContingencia('SEFAZ indisponível no momento da emissao');
                      setContingenciaModoAtivo(true);
                    }
                    const contRes = await NfceService.emitirContingencia(saleIdToEmit, itemsOverlay);
                    if (contRes.ok || contRes.status === 'CONTINGENCIA') {
                      setNfceStatus('success');
                      setNfceMessage('NFC-e emitida em CONTINGÊNCIA!\nSerá transmitida automaticamente quando a SEFAZ voltar.');
                      setNfceData({ ...contRes, isContingencia: true });
                      await loadSales();
                      try {
                        const freshSaleRes = await saleService.getById(saleIdToEmit);
                        if (freshSaleRes.data) setSelectedSale(freshSaleRes.data);
                      } catch {}
                    } else {
                      setNfceStatus('error');
                      setNfceMessage(contRes.error || 'Erro ao emitir em contingência.');
                    }
                  } catch (contErr: any) {
                    setNfceStatus('error');
                    setNfceMessage(typeof contErr === 'string' ? contErr : (contErr.message || 'Falha na contingência.'));
                  }
                }},
              ]
            );
          }
        } else {
          setNfceStatus('error');
          const motivoStr = res.motivo || res.message || res.error || 'Erro: Nota Rejeitada pela SEFAZ.';
          setNfceMessage(motivoStr);
          setContingenciaSaleId(saleIdToEmit);
          setContingenciaItems(itemsOverlay || []);
          
          // Captura e correção automática de dados fiscais rejeitados pela SEFAZ
          const match = motivoStr.match(/nItem:?\s*(\d+)/i);
          const motivoLower = motivoStr.toLowerCase();
          const isFiscalDataError = motivoLower.includes('ncm') || motivoLower.includes('cfop') || motivoLower.includes('csosn');
          
          if (match && isFiscalDataError && fullSale && Array.isArray(fullSale.itens)) {
            const itemNum = parseInt(match[1], 10);
            const itemIndex = itemNum - 1;
            
            if (itemIndex >= 0 && itemIndex < fullSale.itens.length) {
              const itemComErro = fullSale.itens[itemIndex];
              const p = (itemComErro as any).product || (itemComErro as any).produto;
              const isPopulated = p && typeof p === 'object' && !Array.isArray(p);
              
              const pidNum = (itemComErro as any).productId || (itemComErro as any).produtoId;
              const pidFromProduto = isPopulated ? (p._id || p.id) : undefined;
              const pid = String(pidNum || pidFromProduto || '');
              
              if (pid) {
                const toStr = (v: any) => (v != null && v !== '' ? String(v) : '');
                const pNcm = toStr(p?.ncm ?? (itemComErro as any)?.ncm);
                const pCfop = toStr(p?.cfop ?? (itemComErro as any)?.cfop);
                const pCsosn = toStr(p?.csosn ?? (itemComErro as any)?.csosn);
                
                // Abre o modal de correção automática para este item específico rejeitado
                const missingProd = {
                  _id: itemComErro._id,
                  productId: pid,
                  nomeProduto: itemComErro.nomeProduto || (isPopulated ? p.nome : 'Produto desconhecido'),
                  ncm: pNcm || null,
                  cfop: pCfop || null,
                  csosn: pCsosn || null,
                  avisoRejeicao: `Item rejeitado pela SEFAZ: ${motivoStr}`
                };
                
                setTimeout(() => {
                  setNfceModalVisible(false); // Fecha o modal de status da emissão
                  setMissingFiscalProducts([missingProd]);
                  setPendingNfceSaleId(saleIdToEmit);
                  setFiscalModalVisible(true); // Abre a tela de correção
                }, 1500);
              }
            }
          }
        }
      }
    } catch (e: any) {
      console.error('Erro Retro NFC-e:', e);
      const msgErro = typeof e === 'string' ? e : (e.message || 'Falha de comunicação.');
      const isComunicacao = msgErro.toLowerCase().includes('network') ||
        msgErro.toLowerCase().includes('timeout') ||
        msgErro.toLowerCase().includes('econnrefused') ||
        msgErro.toLowerCase().includes('enotfound') ||
        msgErro.toLowerCase().includes('comunica');

      if (isComunicacao) {
        setContingenciaSaleId(saleIdToEmit);
        setContingenciaItems(itemsOverlay || []);
        setNfceStatus('error');
        setNfceMessage('Sem conexão com o servidor. Deseja emitir em CONTINGÊNCIA?');
        
        if (Platform.OS !== 'web') {
          Alert.alert(
            '⚠️ Sem Conexão',
            'Não foi possível conectar ao servidor/SEFAZ.\nDeseja emitir o cupom em MODO CONTINGÊNCIA?\n\nO cupom será transmitido automaticamente quando a conexão voltar.',
            [
              { text: 'Não', style: 'cancel', onPress: () => {
                setNfceStatus('error');
                setNfceMessage(msgErro);
              }},
              { text: 'Emitir em Contingência', onPress: async () => {
                setNfceStatus('loading');
                setNfceMessage('Emitindo em CONTINGÊNCIA...');
                try {
                  if (!contingenciaModoAtivo) {
                    await NfceService.ativarContingencia('Falha de conexao com a SEFAZ');
                    setContingenciaModoAtivo(true);
                  }
                  const contRes = await NfceService.emitirContingencia(saleIdToEmit, itemsOverlay);
                  if (contRes.ok || contRes.status === 'CONTINGENCIA') {
                    setNfceStatus('success');
                    setNfceMessage('NFC-e emitida em CONTINGÊNCIA!\nSerá transmitida automaticamente quando a SEFAZ voltar.');
                    setNfceData({ ...contRes, isContingencia: true });
                    await loadSales();
                    try {
                      const freshSaleRes = await saleService.getById(saleIdToEmit);
                      if (freshSaleRes.data) setSelectedSale(freshSaleRes.data);
                    } catch {}
                  } else {
                    setNfceStatus('error');
                    setNfceMessage(contRes.error || 'Erro ao emitir em contingência.');
                  }
                } catch (contErr: any) {
                  setNfceStatus('error');
                  setNfceMessage(typeof contErr === 'string' ? contErr : (contErr.message || 'Falha na contingência.'));
                }
              }},
            ]
          );
        }
      } else {
        setNfceStatus('error');
        setNfceMessage(msgErro);
        setContingenciaSaleId(saleIdToEmit);
        setContingenciaItems(itemsOverlay || []);

        // Captura e correção automática de dados fiscais rejeitados pela SEFAZ no bloco catch
        const match = msgErro.match(/nItem:?\s*(\d+)/i);
        const motivoLower = msgErro.toLowerCase();
        const isFiscalDataError = motivoLower.includes('ncm') || motivoLower.includes('cfop') || motivoLower.includes('csosn');
        
        if (match && isFiscalDataError && fullSale && Array.isArray(fullSale.itens)) {
          const itemNum = parseInt(match[1], 10);
          const itemIndex = itemNum - 1;
          
          if (itemIndex >= 0 && itemIndex < fullSale.itens.length) {
            const itemComErro = fullSale.itens[itemIndex];
            const p = (itemComErro as any).product || (itemComErro as any).produto;
            const isPopulated = p && typeof p === 'object' && !Array.isArray(p);
            
            const pidNum = (itemComErro as any).productId || (itemComErro as any).produtoId;
            const pidFromProduto = isPopulated ? (p._id || p.id) : undefined;
            const pid = String(pidNum || pidFromProduto || '');
            
            if (pid) {
              const toStr = (v: any) => (v != null && v !== '' ? String(v) : '');
              const pNcm = toStr(p?.ncm ?? (itemComErro as any)?.ncm);
              const pCfop = toStr(p?.cfop ?? (itemComErro as any)?.cfop);
              const pCsosn = toStr(p?.csosn ?? (itemComErro as any)?.csosn);
              
              // Abre o modal de correção automática para este item específico rejeitado
              const missingProd = {
                _id: itemComErro._id,
                productId: pid,
                nomeProduto: itemComErro.nomeProduto || (isPopulated ? p.nome : 'Produto desconhecido'),
                ncm: pNcm || null,
                cfop: pCfop || null,
                csosn: pCsosn || null,
                avisoRejeicao: `Item rejeitado pela SEFAZ: ${msgErro}`
              };
              
              setTimeout(() => {
                setNfceModalVisible(false); // Fecha o modal de status da emissão
                setMissingFiscalProducts([missingProd]);
                setPendingNfceSaleId(saleIdToEmit);
                setFiscalModalVisible(true); // Abre a tela de correção
              }, 1500);
            }
          }
        }
      }
    }
  };

  const handleEmitRetroNfce = async (sale: Sale) => {
    if (!sale) return;
    const saleIdStr = String(sale._id);

    console.log('[Retro NFC-e] Varredura fiscal para venda:', saleIdStr);
    const missingProducts: any[] = [];
    
    if (sale.itens && Array.isArray(sale.itens)) {
      sale.itens.forEach(item => {
        const p = (item as any).product || (item as any).produto;
        const isPopulated = p && typeof p === 'object' && !Array.isArray(p);

        const pidNum = (item as any).productId || (item as any).produtoId;
        const pidFromProduto = isPopulated ? (p._id || p.id) : undefined;
        const pid = String(pidNum || pidFromProduto || '');

        if (!pid) return;

        const toStr = (v: any) => (v != null && v !== '' ? String(v) : '');
        const pNcm = toStr(p?.ncm ?? (item as any)?.ncm);
        const pCfop = toStr(p?.cfop ?? (item as any)?.cfop);
        const pCsosn = toStr(p?.csosn ?? (item as any)?.csosn);

        const isInvalidNcm = !pNcm || pNcm.replace(/\D/g, '').length !== 8 || pNcm === '00000000' || pNcm === '99998888';
        const isInvalidCfop = !pCfop || pCfop.replace(/\D/g, '').length !== 4;
        const isInvalidCsosn = !pCsosn || pCsosn.replace(/\D/g, '').length < 3;

        if (!isPopulated || isInvalidNcm || isInvalidCfop || isInvalidCsosn) {
          if (!missingProducts.some(m => m.productId === pid)) {
            missingProducts.push({
              _id: item._id,
              productId: pid,
              nomeProduto: item.nomeProduto || (isPopulated ? p.nome : 'Produto desconhecido'),
              ncm: pNcm || null,
              cfop: pCfop || null,
              csosn: pCsosn || null
            });
          }
        }
      });
    }

    if (missingProducts.length > 0) {
      console.log('[Retro NFC-e] Produtos com dados ausentes encontrados:', missingProducts.length);
      setMissingFiscalProducts(missingProducts);
      setPendingNfceSaleId(saleIdStr);
      setFiscalModalVisible(true);
    } else {
      console.log('[Retro NFC-e] Todos os produtos estão corretos. Transmitindo...');
      transmitRetroNfce(saleIdStr, sale.itens, sale);
    }
  };

  // ── Helpers de UI ─────────────────────────────────────────────────────────

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'mesa': return 'restaurant';
      case 'balcao': return 'storefront';
      case 'comanda': return 'receipt';
      case 'delivery': return 'bicycle';
      default: return 'bag';
    }
  };

  const getTypeText = (type: string) => {
    switch (type) {
      case 'mesa': return 'Mesa';
      case 'balcao': return 'Balcão';
      case 'comanda': return 'Comanda';
      case 'delivery': return 'Delivery';
      default: return 'Outros';
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'mesa': return '#2196F3';
      case 'balcao': return '#FF9800';
      case 'comanda': return '#9C27B0';
      case 'delivery': return '#4CAF50';
      default: return '#757575';
    }
  };

  // ── Render Card ───────────────────────────────────────────────────────────

  const renderSale = ({ item }: { item: Sale }) => {
    const fiscal = isFiscal(item);
    const dateFormatted = new Date(item.dataVenda).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const typeColor = getTypeColor(item.tipoVenda);
    const saleIdDisplay = `#${item.numeroComanda || item.nomeComanda || item._id.slice(-6)}`;

    return (
      <TouchableOpacity
        style={[styles.saleRow, { borderLeftColor: typeColor }]}
        onPress={() => {
          setSelectedSale(item);
          setModalVisible(true);
        }}
        activeOpacity={0.7}
      >
        {/* Coluna 1: ID / Tipo e Badge Fiscal */}
        <View style={styles.colSaleId}>
          <View style={styles.saleNumberRow}>
            <Text style={styles.saleNumber}>{saleIdDisplay}</Text>
            <View style={[styles.fiscalBadge, fiscal ? styles.fiscalBadgeFiscal : styles.fiscalBadgeComum]}>
              <Ionicons
                name={fiscal ? 'shield-checkmark' : 'document-text'}
                size={10}
                color="#fff"
              />
              <Text style={styles.fiscalBadgeText}>{fiscal ? 'NFC-e' : 'Comum'}</Text>
            </View>
          </View>
          <View style={styles.typeContainer}>
            <SafeIcon name={getTypeIcon(item.tipoVenda) as any} size={13} color={typeColor} fallbackText="•" />
            <Text style={[styles.typeText, { color: typeColor }]} numberOfLines={1}>
              {getTypeText(item.tipoVenda)}{item.mesa?.numero ? ` ${item.mesa.numero}` : ''}
            </Text>
          </View>
        </View>

        {/* Coluna 2: Cliente, Data e Pagamento */}
        <View style={styles.colSaleCustomer}>
          <View style={styles.customerRow}>
            <SafeIcon name="person" size={12} color="#64748B" fallbackText="👤" />
            <Text style={styles.customerName} numberOfLines={1}>
              {item.cliente?.nome || 'Cliente não informado'}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaText}>⏱ {dateFormatted}</Text>
            {!!item.formaPagamento && (
              <Text style={styles.metaText}>• 💳 {item.formaPagamento}</Text>
            )}
          </View>
        </View>

        {/* Coluna 3: Status e Valor Total */}
        <View style={styles.colSaleTotal}>
          <Text style={styles.totalText}>R$ {item.total.toFixed(2)}</Text>
          <Text style={[styles.statusText, { color: item.status === 'finalizada' ? '#16A34A' : '#DC2626' }]}>
            {item.status === 'finalizada' ? 'Finalizada' : 'Cancelada'}
          </Text>
        </View>

        {/* Coluna 4: Botão de Ação Rápida */}
        <View style={styles.colSaleActions}>
          {item.status === 'finalizada' ? (
            <TouchableOpacity
              style={[styles.quickReprintBtn, fiscal ? styles.quickReprintFiscal : styles.quickReprintComum]}
              onPress={() => handleReprint(item)}
              activeOpacity={0.7}
            >
              <Ionicons name="print-outline" size={13} color="#fff" />
              <Text style={styles.quickReprintText}>
                {fiscal ? 'NFC-e' : 'Recibo'}
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={{ width: 70 }} />
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const renderDateFilterButton = (filter: DateFilter, label: string) => (
    <TouchableOpacity
      style={[styles.dateFilterButton, dateFilter === filter && styles.activeDateFilterButton]}
      onPress={() => setDateFilter(filter)}
    >
      <Text style={[styles.dateFilterButtonText, dateFilter === filter && styles.activeDateFilterButtonText]}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  // Filtros de tipo com opções fiscal/não fiscal
  const typeFilters = [
    { key: 'all', label: 'Todos' },
    { key: 'fiscal', label: '🟢 Fiscal' },
    { key: 'nao_fiscal', label: '🔵 Comum' },
    { key: 'mesa', label: 'Mesa' },
    { key: 'balcao', label: 'Balcão' },
    { key: 'comanda', label: 'Comanda' },
    { key: 'delivery', label: 'Delivery' },
  ];

  // Estatísticas
  const totalSales = filteredSales.length;
  const totalRevenue = filteredSales.reduce((sum, s) => sum + s.total, 0);
  const totalFiscais = filteredSales.filter(isFiscal).length;

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <View style={styles.container}>
      <ScreenIdentifier screenName="Histórico" />

      {/* Conteúdo Centralizado e Responsivo */}
      <View style={styles.contentWrapper}>
        {/* Barra de Topo Compacta Integrada: Estatísticas + Período */}
        <View style={styles.topDashboardCard}>
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{totalSales}</Text>
              <Text style={styles.statLabel}>Vendas</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={[styles.statNumber, { color: '#0F172A' }]}>R$ {totalRevenue.toFixed(2)}</Text>
              <Text style={styles.statLabel}>Faturamento</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={[styles.statNumber, { color: '#16A34A' }]}>{totalFiscais}</Text>
              <Text style={styles.statLabel}>Com NFC-e</Text>
            </View>
          </View>

          <View style={styles.dateFiltersRow}>
            {renderDateFilterButton('today', 'Hoje')}
            {renderDateFilterButton('week', 'Semana')}
            {renderDateFilterButton('month', 'Mês')}
            {renderDateFilterButton('all', 'Todos')}
          </View>
        </View>

        {/* Busca e Filtros de Tipo */}
        <View style={styles.searchWrapper}>
          <SearchAndFilter
            searchText={searchText}
            onSearchChange={setSearchText}
            searchPlaceholder="Buscar por número, cliente, CPF..."
            filters={typeFilters}
            selectedFilter={typeFilter}
            onFilterChange={(k) => setTypeFilter(k as FilterType)}
          />
        </View>

        {/* Lista de Vendas */}
        <FlatList
          data={filteredSales}
          renderItem={renderSale}
          keyExtractor={(item) => item._id}
          contentContainerStyle={styles.listContainer}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <SafeIcon name="document-text-outline" size={64} color="#CBD5E1" fallbackText="doc" />
              <Text style={styles.emptyText}>Nenhuma venda encontrada</Text>
            </View>
          }
        />
      </View>

      {/* ── Modal de Detalhes ─────────────────────────────────────────────── */}
      <Modal
        visible={modalVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setModalVisible(false)}
      >
        {selectedSale && (
          <View style={styles.modalOverlay}>
            <TouchableOpacity
              style={styles.modalBackdrop}
              activeOpacity={1}
              onPress={() => setModalVisible(false)}
            />
            <View style={styles.modalContainer}>
              {/* Header */}
              <View style={styles.modalHeader}>
                <View style={styles.modalHeaderLeft}>
                  <Text style={styles.modalTitle}>Detalhes da Venda</Text>
                  <Text style={styles.modalSubTitle}>
                    #{selectedSale.numeroComanda || selectedSale.nomeComanda || selectedSale._id.slice(-6)}
                  </Text>
                </View>

                <View style={styles.modalHeaderRight}>
                  {/* Total em destaque no cabeçalho */}
                  <View style={styles.headerTotalContainer}>
                    <Text style={styles.headerTotalLabel}>TOTAL</Text>
                    <Text style={styles.headerTotalVal}>R$ {selectedSale.total.toFixed(2)}</Text>
                  </View>

                  {/* Badge fiscal no modal */}
                  <View style={[
                    styles.fiscalBadgeLarge,
                    isFiscal(selectedSale) ? styles.fiscalBadgeFiscal : styles.fiscalBadgeComum
                  ]}>
                    <Ionicons
                      name={isFiscal(selectedSale) ? 'shield-checkmark' : 'document-text'}
                      size={13}
                      color="#fff"
                    />
                    <Text style={styles.fiscalBadgeLargeText}>
                      {isFiscal(selectedSale) ? 'NFC-e Autorizada' : 'Cupom Comum'}
                    </Text>
                  </View>

                  <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.closeBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <SafeIcon name="close" size={22} color="#475569" fallbackText="×" />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Corpo rolável com grid compacto de metadados e itens */}
              <ScrollView
                style={styles.modalContent}
                contentContainerStyle={{ paddingBottom: 10 }}
                showsVerticalScrollIndicator={false}
              >
                {/* Dados da venda em 2 colunas */}
                <View style={styles.saleDetailCard}>
                  <View style={styles.detailGrid}>
                    <View style={styles.gridCol}>
                      <View style={styles.compactInfoItem}>
                        <Text style={styles.compactInfoLabel}>Funcionário</Text>
                        <Text style={styles.compactInfoValue} numberOfLines={1}>
                          {selectedSale.funcionario?.nome || 'Não informado'}
                        </Text>
                      </View>
                      <View style={styles.compactInfoItem}>
                        <Text style={styles.compactInfoLabel}>Tipo / Local</Text>
                        <Text style={styles.compactInfoValue} numberOfLines={1}>
                          {getTypeText(selectedSale.tipoVenda)}{selectedSale.mesa?.numero ? ` (Mesa ${selectedSale.mesa.numero})` : ''}
                        </Text>
                      </View>
                      {selectedSale.cliente?.nome && selectedSale.cliente.nome !== 'Não informado' && (
                        <View style={styles.compactInfoItem}>
                          <Text style={styles.compactInfoLabel}>Cliente</Text>
                          <Text style={styles.compactInfoValue} numberOfLines={1}>
                            {selectedSale.cliente.nome}
                          </Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.gridCol}>
                      <View style={styles.compactInfoItem}>
                        <Text style={styles.compactInfoLabel}>Pagamento</Text>
                        <Text style={styles.compactInfoValue} numberOfLines={1}>
                          {selectedSale.formaPagamento || 'Não informado'}
                        </Text>
                      </View>
                      <View style={styles.compactInfoItem}>
                        <Text style={styles.compactInfoLabel}>Data / Hora</Text>
                        <Text style={styles.compactInfoValue} numberOfLines={1}>
                          {new Date(selectedSale.dataVenda).toLocaleString('pt-BR')}
                        </Text>
                      </View>
                      {selectedSale.cliente?.cpf && (
                        <View style={styles.compactInfoItem}>
                          <Text style={styles.compactInfoLabel}>CPF Cliente</Text>
                          <Text style={styles.compactInfoValue} numberOfLines={1}>
                            {selectedSale.cliente.cpf}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>

                  {/* Dados fiscais se disponíveis */}
                  {isFiscal(selectedSale) && selectedSale.nfce && (
                    <View style={styles.fiscalInfoBox}>
                      <View style={styles.fiscalInfoRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.compactInfoLabel}>Nº NFC-e</Text>
                          <Text style={styles.fiscalInfoVal}>{selectedSale.nfce.numero || 'N/A'}</Text>
                        </View>
                        <View style={{ flex: 2 }}>
                          <Text style={styles.compactInfoLabel}>Protocolo</Text>
                          <Text style={styles.fiscalInfoVal} numberOfLines={1}>
                            {selectedSale.nfce.protocolo || 'N/A'}
                          </Text>
                        </View>
                      </View>
                    </View>
                  )}
                </View>

                {/* Itens */}
                <View style={styles.itemsContainer}>
                  <View style={styles.itemsHeaderRow}>
                    <Text style={styles.itemsTitle}>Itens da Venda</Text>
                    <Text style={styles.itemsCount}>
                      {Array.isArray(selectedSale.itens) ? `${selectedSale.itens.length} ${selectedSale.itens.length === 1 ? 'item' : 'itens'}` : '0 itens'}
                    </Text>
                  </View>
                  {Array.isArray(selectedSale.itens) && selectedSale.itens.map((item, index) => (
                    <View
                      key={index}
                      style={[
                        styles.itemRow,
                        index === selectedSale.itens.length - 1 && { borderBottomWidth: 0 }
                      ]}
                    >
                      <View style={styles.itemInfo}>
                        <Text style={styles.itemName}>{item.nomeProduto}</Text>
                        <Text style={styles.itemQuantity}>Qtd: {item.quantidade}</Text>
                      </View>
                      <Text style={styles.itemTotal}>R$ {Number(item.subtotal).toFixed(2)}</Text>
                    </View>
                  ))}
                </View>
              </ScrollView>

              {/* ── Rodapé Fixo com Botão de Ação ─────────────────────────── */}
              <View style={styles.modalFooter}>
                {selectedSale.status === 'finalizada' && (
                  <TouchableOpacity
                    style={[
                      styles.reprintMainBtn,
                      isFiscal(selectedSale) ? styles.reprintMainFiscal : styles.reprintMainComum,
                      reprinting && styles.reprintMainDisabled,
                    ]}
                    onPress={() => handleReprint(selectedSale)}
                    disabled={reprinting}
                  >
                    {reprinting ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : (
                      <Ionicons name="print" size={18} color="#fff" />
                    )}
                    <Text style={styles.reprintMainText}>
                      {reprinting
                        ? 'Imprimindo...'
                        : isFiscal(selectedSale)
                          ? '🧾 Reimprimir NFC-e (DANFE)'
                          : '🖨 Reimprimir Recibo Comum'}
                    </Text>
                  </TouchableOpacity>
                )}

                {/* Botão para Gerar Cupom Fiscal (NFC-e) retroativo */}
                {selectedSale.status === 'finalizada' && !isFiscal(selectedSale) && (
                  <TouchableOpacity
                    style={[
                      styles.reprintMainBtn,
                      { backgroundColor: '#F59E0B', marginTop: 8 },
                      reprinting && styles.reprintMainDisabled,
                    ]}
                    onPress={() => handleEmitRetroNfce(selectedSale)}
                    disabled={reprinting}
                  >
                    <Ionicons name="receipt-outline" size={18} color="#fff" />
                    <Text style={styles.reprintMainText}>
                      🧾 Gerar Cupom Fiscal (NFC-e)
                    </Text>
                  </TouchableOpacity>
                )}

                {selectedSale.status === 'cancelada' && (
                  <View style={styles.canceledWarning}>
                    <Ionicons name="warning" size={18} color="#EF4444" />
                    <Text style={styles.canceledWarningText}>
                      Venda cancelada — reimpressão não disponível
                    </Text>
                  </View>
                )}
              </View>
            </View>
          </View>
        )}
      </Modal>

      {/* ── Modais Fiscais de Emissão Retroativa ── */}
      <FiscalDataValidationModal
        visible={fiscalModalVisible}
        products={missingFiscalProducts}
        onCancel={() => {
          setFiscalModalVisible(false);
          setMissingFiscalProducts([]);
          setPendingNfceSaleId(null);
        }}
        onSuccess={async (updatedFiscalData) => {
          setFiscalModalVisible(false);
          setMissingFiscalProducts([]);
          const saleId = pendingNfceSaleId;
          setPendingNfceSaleId(null);
          
          if (saleId && updatedFiscalData) {
            // Força o salvamento na API dos dados corrigidos
            try {
              const promises = Object.keys(updatedFiscalData).map(pid => {
                const payload = updatedFiscalData[pid];
                return api.put(`/product/update/${pid}`, payload);
              });
              await Promise.allSettled(promises);
              await new Promise(r => setTimeout(r, 600)); // Pequena pausa para sincronia do banco
            } catch (e) {
              console.error('[Retro NFC-e] Erro ao atualizar dados fiscais dos produtos:', e);
            }
            
            // Continua com a transmissão atualizando localmente a venda selecionada para que o XML seja gerado com os novos NCMs
            if (selectedSale) {
              const updatedItens = selectedSale.itens.map(item => {
                const p = (item as any).product || (item as any).produto;
                const isPopulated = p && typeof p === 'object' && !Array.isArray(p);
                const pid = String((item as any).productId || (item as any).produtoId || (isPopulated ? (p._id || p.id) : '') || item._id || (item as any).id);
                
                const fiscalInfo = updatedFiscalData[pid];
                if (fiscalInfo) {
                  return {
                    ...item,
                    produto: isPopulated ? {
                      ...p,
                      ncm: fiscalInfo.ncm,
                      cfop: fiscalInfo.cfop,
                      csosn: fiscalInfo.csosn
                    } : {
                      _id: pid,
                      ncm: fiscalInfo.ncm,
                      cfop: fiscalInfo.cfop,
                      csosn: fiscalInfo.csosn
                    }
                  };
                }
                return item;
              });
              
              const updatedSale = { ...selectedSale, itens: updatedItens };
              setSelectedSale(updatedSale);
              transmitRetroNfce(saleId, updatedItens, updatedSale);
            } else {
              transmitRetroNfce(saleId, undefined, undefined);
            }
          }
        }}
      />

      <ImpressaoNfceModal
        visible={nfceModalVisible}
        status={nfceStatus}
        message={nfceMessage}
        nfceData={nfceData}
        onContingenciaPress={contingenciaSaleId ? async () => {
          setNfceStatus('loading');
          setNfceMessage('Emitindo em CONTINGÊNCIA...');
          try {
            if (!contingenciaModoAtivo) {
              await NfceService.ativarContingencia('Falha de conexao com a SEFAZ');
              setContingenciaModoAtivo(true);
            }
            const contRes = await NfceService.emitirContingencia(contingenciaSaleId, contingenciaItems);
            if (contRes.ok || contRes.status === 'CONTINGENCIA') {
              setNfceStatus('success');
              setNfceMessage('NFC-e emitida em CONTINGÊNCIA!\nSerá transmitida automaticamente quando a SEFAZ voltar.');
              setNfceData({ ...contRes, isContingencia: true });
              await loadSales();
              if (selectedSale) {
                const freshSaleRes = await saleService.getById(selectedSale._id);
                if (freshSaleRes.data) setSelectedSale(freshSaleRes.data);
              }
            } else {
              setNfceStatus('error');
              setNfceMessage(contRes.error || 'Erro ao emitir em contingência.');
            }
            setContingenciaSaleId(null);
          } catch (contErr: any) {
            setNfceStatus('error');
            setNfceMessage(typeof contErr === 'string' ? contErr : (contErr.message || 'Falha na contingência.'));
            setContingenciaSaleId(null);
          }
        } : undefined}
        onClose={() => {
          setNfceModalVisible(false);
          setContingenciaSaleId(null);
        }}
      />
    </View>
  );
}

// ─── Estilos ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  contentWrapper: {
    flex: 1,
    maxWidth: 1040,
    width: '100%',
    alignSelf: 'center',
    paddingTop: 10,
  },

  // Barra de Topo Compacta Integrada
  topDashboardCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginHorizontal: 16,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
    flexWrap: 'wrap',
    gap: 12,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  statItem: { alignItems: 'flex-start' },
  statNumber: { fontSize: 16, fontWeight: '800', color: '#1E293B' },
  statLabel: { fontSize: 11, color: '#64748B', fontWeight: '500' },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },

  // Filtros data
  dateFiltersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dateFilterButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  activeDateFilterButton: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  dateFilterButtonText: { fontSize: 12, color: '#475569', fontWeight: '600' },
  activeDateFilterButtonText: { color: '#FFFFFF', fontWeight: '700' },

  // Busca
  searchWrapper: { marginHorizontal: 16, marginBottom: 8, zIndex: 2 },

  // Lista
  listContainer: { paddingHorizontal: 16, paddingBottom: 100 },

  // Linha de venda compacta
  saleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 8,
    borderLeftWidth: 4,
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
  colSaleId: {
    minWidth: 120,
    gap: 3,
  },
  saleNumberRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  saleNumber: { fontSize: 14, fontWeight: '700', color: '#0F172A' },

  // Badge fiscal
  fiscalBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  fiscalBadgeLarge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  fiscalBadgeFiscal: { backgroundColor: '#16A34A' },
  fiscalBadgeComum: { backgroundColor: '#2563EB' },
  fiscalBadgeText: { color: '#fff', fontSize: 9, fontWeight: '700' },
  fiscalBadgeLargeText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },

  typeContainer: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  typeText: { fontSize: 12, fontWeight: '600' },

  colSaleCustomer: {
    flex: 2,
    minWidth: 180,
    gap: 2,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  customerName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  metaText: {
    fontSize: 11,
    color: '#64748B',
  },

  colSaleTotal: {
    minWidth: 90,
    alignItems: 'flex-end',
    gap: 2,
  },
  totalText: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  statusText: { fontSize: 11, fontWeight: '600' },

  colSaleActions: {
    minWidth: 85,
    alignItems: 'flex-end',
  },
  quickReprintBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
  },
  quickReprintFiscal: { backgroundColor: '#16A34A' },
  quickReprintComum: { backgroundColor: '#2563EB' },
  quickReprintText: { color: '#fff', fontSize: 11, fontWeight: '700' },

  // Vazio
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 16, color: '#666', marginTop: 16 },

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
    maxWidth: 540,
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
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
  },
  modalHeaderLeft: { flex: 1, marginRight: 8 },
  modalTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  modalSubTitle: { fontSize: 12, color: '#64748B', marginTop: 1 },
  modalHeaderRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerTotalContainer: { alignItems: 'flex-end', marginRight: 2 },
  headerTotalLabel: { fontSize: 9, fontWeight: '700', color: '#64748B', letterSpacing: 0.5 },
  headerTotalVal: { fontSize: 16, fontWeight: '800', color: '#16A34A' },
  closeBtn: {
    padding: 6,
    borderRadius: 20,
    backgroundColor: '#F8FAFC',
  },
  modalContent: {
    flex: 1,
    paddingHorizontal: 14,
    paddingTop: 12,
  },

  saleDetailCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  detailGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  gridCol: {
    flex: 1,
    gap: 8,
  },
  compactInfoItem: {
    gap: 2,
  },
  compactInfoLabel: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  compactInfoValue: {
    fontSize: 12,
    color: '#1E293B',
    fontWeight: '700',
  },
  fiscalInfoBox: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  fiscalInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  fiscalInfoVal: {
    fontSize: 12,
    color: '#0F172A',
    fontWeight: '700',
  },

  itemsContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 12,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  itemsHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  itemsTitle: { fontSize: 13, fontWeight: '700', color: '#1E293B' },
  itemsCount: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  itemInfo: { flex: 1 },
  itemName: { fontSize: 13, fontWeight: '500', color: '#1E293B' },
  itemQuantity: { fontSize: 11, color: '#64748B', marginTop: 1 },
  itemTotal: { fontSize: 13, fontWeight: '700', color: '#0284C7' },

  // Rodapé fixo
  modalFooter: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
  },
  reprintMainBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  reprintMainFiscal: { backgroundColor: '#16A34A' },
  reprintMainComum: { backgroundColor: '#2563EB' },
  reprintMainDisabled: { opacity: 0.6 },
  reprintMainText: { color: '#fff', fontSize: 14, fontWeight: '700' },

  // Aviso cancelada
  canceledWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  canceledWarningText: { color: '#DC2626', fontSize: 12, fontWeight: '600' },
});