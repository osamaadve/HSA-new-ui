'use client'

import { useState, useCallback, useRef, DragEvent } from 'react'

export interface DragDropItem {
    id: string
    order: number
    [key: string]: unknown
}

export interface UseDragDropOptions<T extends DragDropItem> {
    items: T[]
    onReorder: (items: T[]) => void
    onDragStart?: (item: T, index: number) => void
    onDragEnd?: (item: T, index: number) => void
}

export interface UseDragDropReturn<T extends DragDropItem> {
    items: T[]
    draggedIndex: number | null
    dragOverIndex: number | null
    isDragging: boolean
    getDragProps: (index: number) => {
        draggable: boolean
        onDragStart: (e: DragEvent) => void
        onDragEnd: (e: DragEvent) => void
        onDragOver: (e: DragEvent) => void
        onDragEnter: (e: DragEvent) => void
        onDragLeave: (e: DragEvent) => void
        onDrop: (e: DragEvent) => void
        'data-dragging': boolean
        'data-drag-over': boolean
    }
    moveItem: (fromIndex: number, toIndex: number) => void
    resetDrag: () => void
}

/**
 * Hook for drag-and-drop reordering of items
 */
export function useDragDrop<T extends DragDropItem>({
    items,
    onReorder,
    onDragStart,
    onDragEnd,
}: UseDragDropOptions<T>): UseDragDropReturn<T> {
    const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
    const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)
    const dragCounter = useRef(0)

    const moveItem = useCallback((fromIndex: number, toIndex: number) => {
        if (fromIndex === toIndex) return

        const newItems = [...items]
        const [removed] = newItems.splice(fromIndex, 1)
        newItems.splice(toIndex, 0, removed)

        // Update order property
        const reorderedItems = newItems.map((item, index) => ({
            ...item,
            order: index,
        }))

        onReorder(reorderedItems)
    }, [items, onReorder])

    const handleDragStart = useCallback((index: number) => (e: DragEvent) => {
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', String(index))
        
        // Set drag image
        const target = e.currentTarget as HTMLElement
        if (target) {
            e.dataTransfer.setDragImage(target, 0, 0)
        }

        setDraggedIndex(index)
        onDragStart?.(items[index], index)

        // Add a slight delay for visual feedback
        requestAnimationFrame(() => {
            target.style.opacity = '0.5'
        })
    }, [items, onDragStart])

    const handleDragEnd = useCallback((index: number) => (e: DragEvent) => {
        const target = e.currentTarget as HTMLElement
        target.style.opacity = '1'

        if (draggedIndex !== null && dragOverIndex !== null && draggedIndex !== dragOverIndex) {
            moveItem(draggedIndex, dragOverIndex)
        }

        setDraggedIndex(null)
        setDragOverIndex(null)
        dragCounter.current = 0

        onDragEnd?.(items[index], index)
    }, [draggedIndex, dragOverIndex, items, moveItem, onDragEnd])

    const handleDragOver = useCallback((e: DragEvent) => {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
    }, [])

    const handleDragEnter = useCallback((index: number) => (e: DragEvent) => {
        e.preventDefault()
        dragCounter.current++

        if (draggedIndex !== index) {
            setDragOverIndex(index)
        }
    }, [draggedIndex])

    const handleDragLeave = useCallback(() => {
        dragCounter.current--
        if (dragCounter.current === 0) {
            setDragOverIndex(null)
        }
    }, [])

    const handleDrop = useCallback((index: number) => (e: DragEvent) => {
        e.preventDefault()
        
        const fromIndex = parseInt(e.dataTransfer.getData('text/plain'), 10)
        if (!isNaN(fromIndex) && fromIndex !== index) {
            moveItem(fromIndex, index)
        }

        setDraggedIndex(null)
        setDragOverIndex(null)
        dragCounter.current = 0
    }, [moveItem])

    const getDragProps = useCallback((index: number) => ({
        draggable: true,
        onDragStart: handleDragStart(index),
        onDragEnd: handleDragEnd(index),
        onDragOver: handleDragOver,
        onDragEnter: handleDragEnter(index),
        onDragLeave: handleDragLeave,
        onDrop: handleDrop(index),
        'data-dragging': draggedIndex === index,
        'data-drag-over': dragOverIndex === index,
    }), [
        draggedIndex,
        dragOverIndex,
        handleDragStart,
        handleDragEnd,
        handleDragOver,
        handleDragEnter,
        handleDragLeave,
        handleDrop,
    ])

    const resetDrag = useCallback(() => {
        setDraggedIndex(null)
        setDragOverIndex(null)
        dragCounter.current = 0
    }, [])

    return {
        items,
        draggedIndex,
        dragOverIndex,
        isDragging: draggedIndex !== null,
        getDragProps,
        moveItem,
        resetDrag,
    }
}

/**
 * CSS classes for drag-drop styling
 */
export const dragDropStyles = {
    container: 'relative',
    item: 'cursor-grab active:cursor-grabbing transition-all duration-200',
    dragging: 'opacity-50 scale-95 shadow-card-soft z-50',
    dragOver: 'ring-2 ring-primary ring-offset-2 bg-primary/10',
    dropIndicator: 'absolute left-0 right-0 h-1 bg-primary rounded-full',
    dropIndicatorTop: 'top-0 -translate-y-1/2',
    dropIndicatorBottom: 'bottom-0 translate-y-1/2',
}

/**
 * Generate inline styles for drag-drop items
 */
export function getDragDropItemStyle(isDragging: boolean, isDragOver: boolean): React.CSSProperties {
    return {
        opacity: isDragging ? 0.5 : 1,
        transform: isDragging ? 'scale(0.98)' : isDragOver ? 'scale(1.02)' : 'scale(1)',
        boxShadow: isDragging ? '0 10px 40px rgba(0,0,0,0.2)' : isDragOver ? '0 4px 20px rgba(59,130,246,0.3)' : undefined,
        transition: 'all 0.2s ease',
        zIndex: isDragging ? 50 : undefined,
    }
}
