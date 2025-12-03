/**
 * Agent Knowledge Base Page
 * 
 * Searchable knowledge base for agents.
 * - Article search
 * - Category filtering
 * - Most used articles
 * - Quick access during ticket handling
 */

'use client'

import { useState, useEffect } from 'react'
import { Search, BookOpen, TrendingUp } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

interface Article {
    id: string
    title: string
    content_preview: string
    category: {
        name: string
    } | null
    views: number
    helpful_votes: number
    updated_at: string
}

export default function AgentKnowledgePage() {
    const [articles, setArticles] = useState<Article[]>([])
    const [popular, setPopular] = useState<Article[]>([])
    const [loading, setLoading] = useState(true)
    const [searchQuery, setSearchQuery] = useState('')
    const [selectedArticle, setSelectedArticle] = useState<Article | null>(null)

    useEffect(() => {
        loadKnowledge()
    }, [])

    const loadKnowledge = async () => {
        try {
            setLoading(true)
            const response = await fetch('/api/agent/knowledge')

            if (!response.ok) throw new Error('Failed to load knowledge base')

            const data = await response.json()
            setArticles(data.data.articles || [])
            setPopular(data.data.popular || [])
        } catch (error) {
            console.error('Error loading knowledge base:', error)
        } finally {
            setLoading(false)
        }
    }

    const handleSearch = async (e: React.FormEvent) => {
        e.preventDefault()

        if (!searchQuery.trim()) {
            loadKnowledge()
            return
        }

        try {
            const response = await fetch(`/api/agent/knowledge?search=${encodeURIComponent(searchQuery)}`)
            if (!response.ok) throw new Error('Search failed')

            const data = await response.json()
            setArticles(data.data.articles || [])
        } catch (error) {
            console.error('Error searching:', error)
        }
    }

    if (loading) {
        return (
            <div className="flex justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        )
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div>
                <h1 className="text-3xl font-bold">قاعدة المعرفة</h1>
                <p className="text-muted-foreground">ابحث عن المقالات والحلول</p>
            </div>

            {/* Search */}
            <form onSubmit={handleSearch} className="flex gap-4">
                <div className="relative flex-1">
                    <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        placeholder="ابحث في قاعدة المعرفة..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pr-10"
                    />
                </div>
                <Button type="submit">بحث</Button>
            </form>

            <div className="grid gap-6 lg:grid-cols-3">
                {/* Main Articles List */}
                <div className="lg:col-span-2 space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>المقالات</CardTitle>
                        </CardHeader>
                        <CardContent>
                            {articles.length === 0 ? (
                                <p className="text-center text-muted-foreground">
                                    لا توجد مقالات
                                </p>
                            ) : (
                                <div className="space-y-4">
                                    {articles.map((article) => (
                                        <div
                                            key={article.id}
                                            className="cursor-pointer rounded-lg border p-4 transition hover:bg-muted/50"
                                            onClick={() => setSelectedArticle(article)}
                                        >
                                            {article.category && (
                                                <div className="mb-2 flex items-center gap-2">
                                                    <BookOpen className="h-4 w-4 text-primary" />
                                                    <span className="text-sm text-muted-foreground">
                                                        {article.category.name}
                                                    </span>
                                                </div>
                                            )}
                                            <h3 className="mb-2 font-semibold">{article.title}</h3>
                                            <p className="line-clamp-2 text-sm text-muted-foreground">
                                                {article.content_preview}
                                            </p>
                                            <div className="mt-2 flex items-center gap-4 text-xs text-muted-foreground">
                                                <span>{article.views} مشاهدة</span>
                                                <span>{article.helpful_votes} مفيدة</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>

                {/* Sidebar - Popular Articles */}
                <div>
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <TrendingUp className="h-4 w-4" />
                                الأكثر استخداماً
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            {popular.length === 0 ? (
                                <p className="text-center text-sm text-muted-foreground">
                                    لا توجد مقالات شائعة
                                </p>
                            ) : (
                                <div className="space-y-3">
                                    {popular.map((article) => (
                                        <div
                                            key={article.id}
                                            className="cursor-pointer text-sm transition hover:text-primary"
                                            onClick={() => setSelectedArticle(article)}
                                        >
                                            <p className="font-medium">{article.title}</p>
                                            <p className="text-xs text-muted-foreground">
                                                {article.views} مشاهدة
                                            </p>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>

            {/* Article Modal (Simple version - can be enhanced) */}
            {selectedArticle && (
                <Card className="fixed inset-4 z-50 overflow-auto">
                    <CardHeader>
                        <div className="flex items-center justify-between">
                            <CardTitle>{selectedArticle.title}</CardTitle>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setSelectedArticle(null)}
                            >
                                إغلاق
                            </Button>
                        </div>
                    </CardHeader>
                    <CardContent>
                        <div className="prose max-w-none">
                            <p>{selectedArticle.content_preview}</p>
                            {/* Full content would be loaded here */}
                        </div>
                    </CardContent>
                </Card>
            )}
        </div>
    )
}
