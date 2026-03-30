"use client"

import { useState, useEffect } from "react"
import { Plus, Search, FileText, Loader2, Book, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { UploadDialog } from "@/components/knowledge/upload-dialog"
import Link from "next/link"

interface Article {
  article_id: string
  title: string
  category: string | null
  tags: string[]
  is_published: boolean
  is_processing: boolean
  chunk_count: number
  created_at: string
  updated_at: string
}

export default function KnowledgeBasePage() {
  const [articles, setArticles] = useState<Article[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [showUpload, setShowUpload] = useState(false)

  useEffect(() => {
    fetchArticles()
  }, [])

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchArticles()
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  const fetchArticles = async () => {
    try {
      setLoading(true)
      const params = new URLSearchParams()
      if (search) params.set("search", search)

      const res = await fetch(`/api/manager/knowledge/articles?${params}`)
      const data = await res.json()
      setArticles(data.articles || [])
    } catch (error) {
      console.error("Failed to fetch articles:", error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="container mx-auto p-6">
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Book className="h-6 w-6" />
            Knowledge Base
          </h1>
          <p className="text-muted-foreground">
            Manage documentation for AI-powered support
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={fetchArticles}>
            <RefreshCw className="h-4 w-4 me-2" />
            Refresh
          </Button>
          <Button onClick={() => setShowUpload(true)}>
            <Plus className="h-4 w-4 me-2" />
            Upload Document
          </Button>
        </div>
      </div>

      {/* Search */}
      <div className="mb-6">
        <div className="relative max-w-md">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search articles..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="ps-10"
          />
        </div>
      </div>

      {/* Articles Grid */}
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      ) : articles.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <FileText className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
            <h3 className="text-lg font-medium mb-2">No articles yet</h3>
            <p className="text-muted-foreground mb-4">
              Upload your first document to get started with AI-powered support
            </p>
            <Button onClick={() => setShowUpload(true)}>
              <Plus className="h-4 w-4 me-2" />
              Upload Document
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {articles.map((article) => (
            <Link key={article.article_id} href={`/knowledge-base/${article.article_id}`}>
              <Card className="hover:border-primary transition-colors cursor-pointer h-full">
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <CardTitle className="text-lg line-clamp-2">
                      {article.title}
                    </CardTitle>
                    {article.is_processing && (
                      <Loader2 className="h-4 w-4 animate-spin text-muted-foreground flex-shrink-0 ms-2" />
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-1">
                      {article.category && (
                        <Badge variant="secondary">{article.category}</Badge>
                      )}
                      {!article.is_published && (
                        <Badge variant="outline">Draft</Badge>
                      )}
                    </div>
                    {article.tags?.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {article.tags.slice(0, 3).map((tag, i) => (
                          <Badge key={i} variant="outline" className="text-xs">
                            {tag}
                          </Badge>
                        ))}
                        {article.tags.length > 3 && (
                          <Badge variant="outline" className="text-xs">
                            +{article.tags.length - 3}
                          </Badge>
                        )}
                      </div>
                    )}
                    <div className="flex items-center gap-4 text-sm text-muted-foreground">
                      <span>{article.chunk_count} chunks</span>
                      <span>•</span>
                      <span>
                        {new Date(article.updated_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}

      {/* Upload Dialog */}
      <UploadDialog
        open={showUpload}
        onClose={() => setShowUpload(false)}
        onSuccess={() => {
          setShowUpload(false)
          fetchArticles()
        }}
      />
    </div>
  )
}
