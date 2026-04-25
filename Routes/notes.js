const express = require('express')
const Router = express.Router()
const jwt = require('jsonwebtoken')
const Notes = require('../models/Notes')
const cloudinary = require('cloudinary').v2


// cloudinary config
cloudinary.config({
    cloud_name: process.env.CLOUD_NAME,
    api_key: process.env.API_KEY,
    api_secret: process.env.API_SECRET
})


const checkAuth = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization

        if (!authHeader) {
            return res.status(401).json({
                error: "token required"
            })
        }

        const token = authHeader.split(" ")[1]
        console.log(token)

        if (!token) {
            return res.status(401).json({
                error: "invalid token format"
            })
        }

        const decoded = await jwt.verify(token, 'SBS_online_classes 1232')
        req.user = decoded

        next()
    }
    catch (err) {
        console.log(err)
        return res.status(401).json({
            error: "invalid token"
        })
    }
}


// CREATE NOTE (PDF upload)
Router.post('/create', checkAuth, async (req, res) => {
    try {
        if (!req.files || !req.files.pdf) {
            return res.status(400).json({
                error: "pdf file required"
            })
        }

        const file = req.files.pdf

        const result = await cloudinary.uploader.upload(file.tempFilePath, {
            resource_type: "raw"
        })

        const newNote = new Notes({
            title: req.body.title,
            description: req.body.description,
            class: req.body.class,
            subject: req.body.subject,
            pdfUrl: result.secure_url,
            pdfId: result.public_id,
            userId: req.user.userId
        })

        const savedNote = await newNote.save()

        res.status(200).json({
            msg: "note created",
            data: savedNote
        })

    } catch (err) {
        console.log(err)
        res.status(500).json({ error: err })
    }
})


// GET ALL NOTES (no token)
Router.get('/all', async (req, res) => {
    try {
        const notes = await Notes.find().populate('userId','fullName role')

        res.status(200).json({
            data: notes
        })
    }
    catch (err) {
        res.status(500).json({ error: err })
    }
})


// GET MY NOTES
Router.get('/my', checkAuth, async (req, res) => {
    try {
        const notes = await Notes.find({ userId: req.user.userId })

        res.status(200).json({
            data: notes
        })
    }
    catch (err) {
        res.status(500).json({ error: err })
    }
})


// UPDATE NOTE (optional new PDF)
Router.put('/update/:id', checkAuth, async (req, res) => {
    try {
        const note = await Notes.findById(req.params.id)

        if (!note) {
            return res.status(404).json({
                error: "note not found"
            })
        }

        if (note.userId.toString() !== req.user.userId) {
            return res.status(403).json({
                error: "unauthorized"
            })
        }

        let pdfUrl = note.pdfUrl
        let pdfId = note.pdfId

        // agar new pdf aaya hai
        if (req.files && req.files.pdf) {
            // delete old pdf
            await cloudinary.uploader.destroy(note.pdfId, {
                resource_type: "raw"
            })

            const file = req.files.pdf

            const result = await cloudinary.uploader.upload(file.tempFilePath, {
                resource_type: "raw"
            })

            pdfUrl = result.secure_url
            pdfId = result.public_id
        }

        const updatedNote = await Notes.findByIdAndUpdate(
            req.params.id,
            {
                title: req.body.title,
                description: req.body.description,
                class: req.body.class,
                subject: req.body.subject,
                pdfUrl: pdfUrl,
                pdfId: pdfId
            },
            { new: true }
        )

        res.status(200).json({
            msg: "note updated",
            data: updatedNote
        })

    } catch (err) {
        res.status(500).json({ error: err })
    }
})


// DELETE NOTE
Router.delete('/delete/:id', checkAuth, async (req, res) => {
    try {
        const note = await Notes.findById(req.params.id)

        if (!note) {
            return res.status(404).json({
                error: "note not found"
            })
        }

        if (note.userId.toString() !== req.user.userId) {
            return res.status(403).json({
                error: "unauthorized"
            })
        }

        // delete from cloudinary
        await cloudinary.uploader.destroy(note.pdfId, {
            resource_type: "raw"
        })

        await Notes.findByIdAndDelete(req.params.id)

        res.status(200).json({
            msg: "note deleted"
        })

    } catch (err) {
        res.status(500).json({ error: err })
    }
})


//like and unlike
Router.post('/like/:id', checkAuth, async (req, res) => {
    try {
        const note = await Notes.findById(req.params.id)

        if (!note) {
            return res.status(404).json({
                error: "note not found"
            })
        }

        const userId = req.user.userId

        const alreadyLiked = note.likes.includes(userId)

        if (alreadyLiked) {
            // unlike
            note.likes = note.likes.filter((id) => id.toString() !== userId)

            await note.save()

            return res.status(200).json({
                msg: "unliked",
                likesCount: note.likes.length
            })
        } else {
            // like
            note.likes.push(userId)

            await note.save()

            return res.status(200).json({
                msg: "liked",
                likesCount: note.likes.length
            })
        }

    } catch (err) {
        res.status(500).json({ error: err })
    }
})


// comment api
Router.post('/comment/:id', checkAuth, async (req, res) => {
    try {
        const note = await Notes.findById(req.params.id)

        if (!note) {
            return res.status(404).json({
                error: "note not found"
            })
        }

        note.comments.push({
            userId: req.user.userId,
            text: req.body.text
        })

        await note.save()

        res.status(200).json({
            msg: "comment added",
            data: note.comments
        })

    } catch (err) {
        res.status(500).json({ error: err })
    }
})


// delete comment
Router.delete('/comment/:noteId/:commentId', checkAuth, async (req, res) => {
    try {
        const note = await Notes.findById(req.params.noteId)

        if (!note) {
            return res.status(404).json({
                error: "note not found"
            })
        }

        const comment = note.comments.id(req.params.commentId)

        if (!comment) {
            return res.status(404).json({
                error: "comment not found"
            })
        }

        const userId = req.user.userId

        // check permission
        if (
            comment.userId.toString() !== userId &&
            note.userId.toString() !== userId
        ) {
            return res.status(403).json({
                error: "unauthorized"
            })
        }

        comment.remove()
        await note.save()

        res.status(200).json({
            msg: "comment deleted"
        })

    } catch (err) {
        res.status(500).json({ error: err })
    }
})



module.exports = Router