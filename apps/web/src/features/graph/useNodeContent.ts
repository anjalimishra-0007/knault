import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { KnowledgeGraph, KnowledgeNode, NodeContentResponse } from '@knowledge-vault/shared';
import { fetchDocumentPage, fetchNodeContent } from '../../lib/api';
import type { DocumentPageResponse } from '../../lib/api';

export function useNodeContent(
  graph: KnowledgeGraph,
  selectedNode: KnowledgeNode | null,
  selectedDocId: string | null,
  isPagesTabActive: boolean,
) {
  const [contentCache, setContentCache] = useState<{
    graph: KnowledgeGraph;
    entries: Record<string, NodeContentResponse>;
  }>(() => ({ graph, entries: {} }));
  const [contentErrorState, setContentErrorState] = useState<{
    graph: KnowledgeGraph;
    nodeId: string;
    message: string;
  } | null>(null);

  const selectedNodeKey = selectedNode?.id ?? null;
  const defaultPageNum =
    selectedNode?.pageRange?.start ?? selectedNode?.references[0]?.pageNumber ?? 1;
  const [pageOverride, setPageOverride] = useState<{
    nodeKey: string | null;
    pageNum: number;
  } | null>(null);
  const [pageInputOverride, setPageInputOverride] = useState<{
    nodeKey: string | null;
    value: string;
  } | null>(null);

  const browsePageNum =
    pageOverride?.nodeKey === selectedNodeKey ? pageOverride.pageNum : defaultPageNum;
  const pageInput =
    pageInputOverride?.nodeKey === selectedNodeKey
      ? pageInputOverride.value
      : String(defaultPageNum);

  const [rawPageResult, setRawPageResult] = useState<{
    key: string;
    data: DocumentPageResponse | null;
    error: string | null;
  } | null>(null);

  const activeEntries = contentCache.graph === graph ? contentCache.entries : {};
  const nodeContent = selectedNode ? (activeEntries[selectedNode.id] ?? null) : null;
  const contentError =
    selectedNode &&
    contentErrorState &&
    contentErrorState.graph === graph &&
    contentErrorState.nodeId === selectedNode.id
      ? contentErrorState.message
      : null;
  const contentLoading = Boolean(selectedNode && !nodeContent && !contentError);

  useEffect(() => {
    if (!selectedNode || nodeContent) return;

    let cancelled = false;
    fetchNodeContent(graph.folderId, selectedNode.id)
      .then((res) => {
        if (cancelled) return;
        setContentCache((prev) => ({
          graph,
          entries: {
            ...(prev.graph === graph ? prev.entries : {}),
            [selectedNode.id]: res,
          },
        }));
      })
      .catch((err) => {
        if (cancelled) return;
        setContentErrorState({
          graph,
          nodeId: selectedNode.id,
          message:
            err instanceof Error ? err.message : 'Failed to load full PDF content.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [graph, selectedNode, nodeContent]);

  const pageRequestKey =
    isPagesTabActive && selectedDocId ? `${selectedDocId}:${browsePageNum}` : null;

  useEffect(() => {
    if (!pageRequestKey || !selectedDocId) return;

    let cancelled = false;
    fetchDocumentPage(selectedDocId, browsePageNum)
      .then((res) => {
        if (!cancelled) {
          setRawPageResult({ key: pageRequestKey, data: res, error: null });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRawPageResult((prev) => ({
            key: pageRequestKey,
            data: prev?.data ?? null,
            error: err instanceof Error ? err.message : 'Failed to load page.',
          }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [pageRequestKey, selectedDocId, browsePageNum]);

  const rawPage = rawPageResult?.data ?? null;
  const rawPageError =
    rawPageResult?.key === pageRequestKey ? rawPageResult.error : null;
  const rawPageLoading = Boolean(pageRequestKey && rawPageResult?.key !== pageRequestKey);

  const setPageInput = (value: string) => {
    setPageInputOverride({ nodeKey: selectedNodeKey, value });
  };

  const goToPage = (pageNumber: number) => {
    setPageOverride({ nodeKey: selectedNodeKey, pageNum: pageNumber });
    setPageInputOverride({ nodeKey: selectedNodeKey, value: String(pageNumber) });
  };

  const handlePageJump = (e: FormEvent) => {
    e.preventDefault();
    const parsed = Number(pageInput);
    const maxPages = rawPage?.totalPages ?? graph.totalPages ?? 9999;
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= maxPages) {
      setPageOverride({ nodeKey: selectedNodeKey, pageNum: Math.floor(parsed) });
    }
  };

  return {
    nodeContent,
    contentLoading,
    contentError,
    browsePageNum,
    pageInput,
    setPageInput,
    rawPage,
    rawPageLoading,
    rawPageError,
    goToPage,
    handlePageJump,
  };
}
