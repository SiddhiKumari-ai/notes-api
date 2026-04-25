require('dotenv').config()
const express = require('express')
const app = express()
const userRouter = require('./Routes/user')
const notesRouter = require('./Routes/notes')
const mongoose = require('mongoose')
const bodyParser = require('body-parser')
const fileUpload = require('express-fileupload')

// database connection
const connectwithdatabase = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URL)
        console.log("Connected to Database")
    }
    catch (err) {
        console.log(err)
        console.log("Something is wrong")
    }
}

connectwithdatabase()

// middleware (important for file upload like PDF)
app.use(fileUpload({
    useTempFiles: true,
    tempFileDir: '/tmp/'
}))

app.use(bodyParser.urlencoded({ extended: true }))
app.use(bodyParser.json())

// routes
app.use('/user', userRouter)
app.use('/notes',notesRouter)

module.exports = app